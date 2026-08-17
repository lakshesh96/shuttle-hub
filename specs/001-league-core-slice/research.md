# Phase 0 Research: League Core Slice

**Date**: 2026-08-18 | **Feature**: 001-league-core-slice

Every decision below is checked against the constitution's hard constraints: idle cost effectively
zero, ceiling 20 AUD/month, region `ap-southeast-2`, no always-on compute, no NAT Gateway, no idle
load balancer, no provisioned database, managed identity only, and one API plus one datastore plus
one frontend.

The workload is small and spiky: ~40 registered players, ~25 concurrent for two hours roughly four
evenings a month, and near-zero traffic in between. That shape — long idle punctuated by short
bursts — drives almost every choice here toward per-request pricing.

---

## 1. Compute

**Decision**: AWS Lambda, Node.js 22, a single function serving all API routes. Not placed in a VPC.

**Rationale**: Scales to zero by construction, which Principle II requires. Estimated peak load is
around 72,000 requests in the busiest month, comfortably inside the perpetual 1M-request free tier.
Keeping the function out of a VPC is deliberate and load-bearing: a VPC-attached Lambda needing
internet or AWS API access requires a NAT Gateway, which costs roughly 45 AUD/month before a single
byte flows and would breach the ceiling on its own. DynamoDB and Cognito are reached over public
service endpoints with IAM auth, so no VPC is needed.

**Alternatives considered**: Fargate and App Runner both keep a task warm and bill continuously —
rejected outright under "no always-on compute". EC2 is the same problem with more administration.
Lambda@Edge was considered for the API and rejected as needless complexity for a single-region app.

**Note on cold starts**: a Node Lambda cold start is a few hundred milliseconds. On a session night
the function stays warm through the burst. The one cold request per idle period is acceptable
against SC-011's 10-second budget, and provisioned concurrency is explicitly rejected — it is
always-on compute wearing a different hat.

---

## 2. API surface

**Decision**: API Gateway HTTP API with a Cognito JWT authorizer, routing all paths to the single
Lambda.

**Rationale**: HTTP API is the cheap variant, roughly 1.20 AUD per million requests, so under 0.10
AUD/month at our volume. Its built-in JWT authorizer validates Cognito tokens — signature, issuer,
audience, expiry — before the request reaches our code. That is meaningful for Principle III: token
validation is the exact kind of security-critical plumbing we should not be writing.

**Alternatives considered**: A Lambda Function URL is free and was seriously considered, but it has
no built-in JWT validation, so we would hand-roll verification in application code. Saving 0.10 AUD
a month to write security code the constitution tells us not to write is a bad trade. REST API
(v1) costs roughly 3.5× HTTP API and adds features we do not need.

---

## 3. Datastore

**Decision**: DynamoDB, on-demand capacity, single-table design.

**Rationale**: The only AWS database that genuinely costs nothing while idle. Principle II names
"no provisioned database instance unless the plan justifies it against a cheaper serverless
alternative" — there is no justification available, because the cheaper alternative is strictly
better here. Volume is tiny: a full session night is roughly 500 writes, so a few thousand writes
and tens of thousands of reads a month, well under 1 AUD.

**Alternatives considered**:

- *Aurora Serverless v2* — minimum 0.5 ACU billed continuously, roughly 60 AUD/month idle. Breaches
  the ceiling three times over. Rejected.
- *Aurora Serverless v1* — could genuinely pause to zero, but is deprecated and unavailable for new
  clusters. Rejected.
- *RDS on the smallest instance* — always-on, ~20 AUD/month before storage. Rejected.
- *SQLite on EFS or S3* — no always-on cost, but concurrent writes from a scaling Lambda are a
  correctness problem we would have to solve ourselves. Rejected as a false economy.

**The tradeoff being accepted**: we lose SQL. The relational shape here is real — seasons contain
sessions contain rounds contain matches — and expressing that in a single DynamoDB table requires
designing for access patterns up front rather than querying freely later. That work is done in
`data-model.md`. At 40 players the entire dataset fits in memory, so the handful of queries that
would be awkward (standings ordering, cross-season lookups) are resolved by fetching a small set and
sorting in the Lambda rather than by adding indexes.

---

## 4. Identity

**Decision**: Amazon Cognito User Pool with the Hosted UI for sign-up, sign-in, and password reset.
Authentication only — **authorisation reads the role from DynamoDB**.

**Rationale**: Principle III forbids password hashing, session token minting, and password reset
flows of our own. Cognito's Hosted UI supplies all three with no auth code in this repository. Free
below 10,000 monthly active users; we expect 40.

**The important split**: Cognito answers *who is this*. It does not answer *what may they do*. The
role lives in our own data and is read server-side on every request that needs it. Two reasons.
First, a role embedded in a JWT is stale until the token refreshes, so revoking an admin would not
take effect for up to an hour. Second, FR-004 requires every authorisation decision to be evaluated
server-side per request, and reading our own record is the most direct way to satisfy that and to
prove it in a test.

**Alternatives considered**: Cognito groups as the role source — rejected for the staleness reason
above. Auth0 or Clerk — both fine products, both introduce an external vendor and a bill for
something Cognito does free inside the account we are already deploying to.

---

## 5. Frontend

**Decision**: React with Vite and TypeScript, built to static files, served from S3 behind
CloudFront. A Progressive Web App with a service worker.

**Rationale**: A static bundle has no server to keep warm, so the frontend costs effectively nothing
and satisfies Principle II without further thought. CloudFront's perpetual free tier (1TB out,
10M requests monthly) covers this app many times over. The service worker is what makes FR-090
possible — the player's matches for tonight rendering with no network, on the bad venue wifi the
brief calls out.

**Alternatives considered**: Next.js and Remix both want a server for rendering, which means either
always-on compute or Lambda-per-page-view, and a second deployable. Principle VII asks for one
frontend; a static SPA is the version of that with the fewest moving parts. Plain server-rendered
HTML from the API Lambda was considered and rejected because the offline requirement effectively
mandates a client-side app anyway.

**On the service worker**: `vite-plugin-pwa` wraps Workbox and is one dependency against writing
and maintaining cache-invalidation logic by hand. Justified in the dependency table below.

---

## 6. Language

**Decision**: TypeScript throughout — infrastructure, API, rating engine, and frontend.

**Rationale**: One language across four packages means one toolchain, one test runner, and types
shared directly between the API and the frontend rather than duplicated and drifting. The rating
engine is arithmetic over small numbers; nothing about it argues for a second language.

**Alternatives considered**: Python for the rating engine, on the grounds that numerical work often
lands there. Rejected — there is no numerical library in play, and a second runtime means a second
set of Lambda layers, a second test runner, and a duplicated type definition of every entity that
crosses the boundary.

---

## 7. Infrastructure as code

**Decision**: AWS CDK in TypeScript. One `cdk deploy` from a clean account.

**Rationale**: Principle-level requirement — all AWS resources defined in code, deployable from a
clean account with a single command, no console changes. CDK in TypeScript keeps the language count
at one and expresses the Budget alarm, the Cognito pool, and the CloudFront distribution far more
concisely than raw CloudFormation.

**Alternatives considered**: SAM is narrower and would need raw CloudFormation for Cognito and
CloudFront. Terraform is a fine tool that introduces a second language and a state backend to host.
SST adds an abstraction layer over CDK — pleasant, but Principle VII says boring.

---

## 8. Testing

**Decision**: Vitest as the single test runner. Golden-file fixtures for the rating engine, stored
as readable JSON. `fast-check` for property tests over the engine invariants.

**Rationale**: Principle VI mandates tests written before implementation for the rating engine
specifically, including a golden-file test over a full simulated season. Vitest runs TypeScript
natively and covers both the pure engine and the frontend. Golden files are explicit JSON fixtures
rather than inline snapshots, so a reviewer can read the expected season and disagree with it.

The engine invariants that Principle VI names — beating a stronger side gains more, capped
overperformance changes nothing, zero-sum before volatility, time-invariance, walkovers write
nothing — are all universally quantified statements, which is exactly what property testing is for.
`fast-check` generates hundreds of random matches per invariant instead of us hand-picking three.

---

## 9. Rating engine placement

**Decision**: A standalone workspace package, `packages/rating-engine`, with **zero runtime
dependencies** declared in its `package.json`.

**Rationale**: Principle I requires the engine to be a pure function that performs no I/O, reads no
clock, and consults no randomness. Making it a separate package with an empty dependency list turns
that from a code review convention into something the build enforces — it cannot call the AWS SDK,
because the AWS SDK is not installable from inside it. It also makes the golden-file tests runnable
in milliseconds with no mocking.

**Alternatives considered**: a module inside the API package. Simpler by one directory, but the
purity guarantee reverts to a promise rather than a constraint, and the engine is the one piece of
this system where a silent violation would be expensive.

---

## 10. Recompute and event immutability

This is the hardest design question in the feature, so it is recorded here rather than buried in the
data model.

**The tension**: FR-072 makes RatingEvents immutable once written. FR-101 requires that correcting a
historical result — or confirming a newcomer's placeholder rating — recomputes every affected rating
from that point forward. Those two statements cannot both hold if a recompute edits existing events.

**Decision**: two layers.

- The **ledger** is the immutable input history: match results, seedings, and overrides, in order.
  Nothing ever modifies a ledger entry; a correction appends a new one that supersedes an earlier one.
- **RatingEvents** are the computed output, written in **generations**. A recompute does not touch
  the previous generation's events. It writes a new generation and advances the season's current
  generation pointer. Superseded generations are retained, which is what lets a player see that
  their rating changed because of an admin correction (FR-103).

**Rationale**: this satisfies FR-072 literally — no event is ever mutated — while giving FR-101 the
rewrite it needs. It also produces the audit trail Principle V wants for free, since the before and
after of a correction are both on disk. At this scale a full-season regeneration is roughly 6,400
small items, which DynamoDB writes in a couple of seconds for a few cents.

**Alternatives considered**: mutating RatingEvents in place, with the ledger as the sole immutable
record. Simpler to read and half the storage, but it contradicts an explicit MUST and loses the
visible history of a correction. Rejected. Appending compensating adjustment events was also
considered and rejected — it makes each match's recorded before/after wrong, which is precisely what
players would be looking at when they query a rating.

**Carried into design**: see `data-model.md` for the generation pointer and the read path, and the
Complexity Tracking table in `plan.md` for the one place this brushes against FR-073.

---

## 11. Cost model

Approximate, ap-southeast-2, at the scale in the spec. Verify against the Budget alarm after first
deploy rather than trusting this table.

| Service | Basis | Monthly estimate (AUD) |
|---|---|---|
| Lambda | ~72k requests, 512MB, short duration | 0.00 — free tier |
| API Gateway HTTP API | ~72k requests | 0.09 |
| DynamoDB on-demand | ~3k writes, ~60k reads, <1GB | 0.30 |
| Cognito | 40 monthly active users | 0.00 — free below 10k |
| S3 | static bundle, a few MB | 0.05 |
| CloudFront | well inside 1TB / 10M requests | 0.00 — free tier |
| CloudWatch Logs | 14-day retention | 0.50 |
| Route 53 | not used — see the domain decision below | 0.00 |
| **Total** | | **~0.95** |

Under 5% of the 20 AUD ceiling. The headroom matters: it means an unexpected traffic spike or a
retry storm cannot quietly bankrupt the project before the alarm fires.

**Domain, decided 2026-08-18**: the app is served on the default `*.cloudfront.net` hostname. No
Route 53 hosted zone, no ACM certificate, no DNS to manage. At 0.75 AUD/month a hosted zone would
have been the single largest line in this table — more than everything else combined — for a
cosmetic gain to an audience of forty people who will reach the app from a bookmark or a WhatsApp
link. Revisit whenever a nicer URL is worth roughly doubling the running cost; nothing in the design
depends on the hostname, so switching later is a CloudFront alias and a DNS record.

**Required before first deploy** (Principle II): an AWS Budget with an alarm at 20 AUD, defined in
CDK alongside everything else. Log retention is set explicitly to 14 days, because CloudWatch's
default of "never expire" is the most common way small AWS projects develop a slow leak.

### Two things discovered when the budget was actually deployed, 2026-08-18

**The account bills in USD, and AWS Budgets rejects any other unit.** `AUD is not in the supported
unit set: [USD]`. The constitutional ceiling of 20 AUD is therefore expressed as **12 USD**, derived
from a deliberately pessimistic rate of 0.60 USD/AUD rather than spot. Rounding down matters: at spot
(~0.65) a 13 USD budget would sit *above* 20 AUD, so the alarm would fire only after the ceiling had
already been breached. At 12 USD the alarm fires at or before the ceiling across every plausible rate.
Revisit if AUD/USD moves durably below 0.60.

**The account is shared with another project.** A pre-existing `jarvis-network-monthly` budget sits in
the same account. This means an unfiltered budget over-counts — shuttle-hub gets blamed for spend it
did not cause. The budget is deliberately left unfiltered for now, because that errs toward alarming
early rather than never. Every resource is tagged `project=shuttle-hub` from the first deploy so the
precise figure is available later; switching the budget to a `TagKeyValue` filter needs the cost
allocation tag activated at account level, which AWS only permits once a billable resource carries
the tag, and then takes up to 24 hours to populate. A filter enabled before that matches nothing, and
a budget matching nothing never alarms.

---

## 12. New dependency and service justifications

Principle VII requires a one-paragraph justification per new runtime dependency or AWS service,
naming the problem it solves and the simpler option it beats.

| Addition | Problem it solves | Simpler option it beats |
|---|---|---|
| Lambda | Runs the API without a server that idles | Fargate/EC2, both billed while nothing happens |
| API Gateway HTTP API | Routing plus managed JWT validation | Function URL, which is free but makes us hand-roll token verification |
| DynamoDB | Persistence with genuinely zero idle cost | Aurora Serverless v2, which bills ~60 AUD/month to sit still |
| Cognito | Sign-up, sign-in, password reset with no auth code of ours | Writing our own, which Principle III forbids |
| S3 + CloudFront | Static hosting with no origin server | Serving the frontend from the API Lambda, adding cost and latency per page |
| CloudWatch Budgets | Constitutional requirement — alarm at the ceiling | Manual billing checks, which nobody does |
| `vite-plugin-pwa` | Service worker and cache invalidation for the offline requirement | Hand-written service worker, easy to write and hard to invalidate correctly |
| `fast-check` | Property tests over the engine invariants Principle VI names | Hand-picked examples, which test three cases instead of hundreds |
| `zod` | One schema per request shape, validating untrusted input at the boundary | Hand-written validators, more code and easy to skip under time pressure |

**Explicitly not added**: no queue, no event bus, no cache layer, no GraphQL, no ORM, no state
management library beyond React's own, no component framework. None has a measured problem to solve
here, and Principle VII says they wait until one appears.

---

## Open items carried into implementation

None blocking. One thing to settle during build rather than now:

1. **Log retention tuning.** 14 days is a starting guess; adjust once real log volume is visible.

*Resolved 2026-08-18: the custom domain question — default CloudFront hostname, see §11.*
