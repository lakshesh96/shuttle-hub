# Implementation Plan: League Core Slice

**Branch**: `001-league-core-slice` | **Date**: 2026-08-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-league-core-slice/spec.md`

**Governance**: `.specify/memory/constitution.md` v1.4.0 · **Rating formula**:
`badminton_rating_algorithm.md` (normative)

## Summary

A mobile-first web app that runs a weekly casual badminton league: accounts and roles with an
admin/player persona switch, seasons with their rating settings, sessions with registration, a
waitlist and an explicit close, admin-entered doubles pairings, scores entered by either an admin or
the players on the court, a shared schedule board, standings, an admin task queue for seeding new
players' ratings, and a per-player rating that updates after every match and can be replayed exactly
from history.

The technical approach is dictated almost entirely by Principle II. A group of forty people playing
four evenings a month, on a personal AWS account with a 20 AUD ceiling, means every component must
cost nothing while idle. That yields: Lambda behind an HTTP API, DynamoDB on-demand, Cognito for
identity, and a static React PWA on S3 and CloudFront — all TypeScript, all defined in one CDK app,
with an estimated steady-state cost around 0.95 AUD/month.

The one genuinely interesting design problem is reconciling immutable rating events with
recompute-on-correction. Resolved with a two-layer model: an append-only ledger of inputs, and rating
events written in generations, where a recompute writes a new generation rather than editing the old
one. Full reasoning in [research.md](./research.md) §10.

## Technical Context

**Language/Version**: TypeScript 5.x on Node.js 22 (Lambda runtime, CDK, and frontend build)

**Primary Dependencies**: React 19 + Vite (frontend), `zod` (boundary validation), `vite-plugin-pwa`
(service worker), AWS SDK v3 (API only), AWS CDK v2 (infrastructure), `fast-check` (property tests).
The rating engine package declares **zero** runtime dependencies.

**Storage**: DynamoDB, single table `shuttle-hub`, on-demand capacity, one GSI

**Testing**: Vitest across all packages. Golden-file JSON fixtures plus `fast-check` property tests
for the rating engine, per Principle VI

**Target Platform**: Mobile web, 375px-first. Static SPA on CloudFront; API on Lambda in
`ap-southeast-2`

**Project Type**: Web application — one static frontend, one API, one datastore

**Performance Goals**: A 6-court round entered in under 2 minutes at ≤3 taps per match (SC-003);
rating and next session findable within 10 seconds of opening the app (SC-011); 25 concurrent users
on a session night with no degradation (SC-010)

**Constraints**: Idle cost effectively zero; ≤20 AUD/month; `ap-southeast-2`; no NAT Gateway, no
always-on compute, no provisioned database; managed identity only; matches-for-tonight must render
offline; WCAG 2.1 AA

**Scale/Scope**: ~40 players, ~25 concurrent on a session night, 6 courts, 8 rounds, ~20 sessions per
season. Under 10,000 database items and under 10MB per season. 8 user stories, 107 functional
requirements

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Gate | Pre-design | Post-design |
|---|---|---|---|
| **I. Ratings deterministic and replayable** | Engine is a pure function of `(ratings, result, settings)`; no I/O, clock, or randomness. Every change is an immutable event. Full rebuild reproduces current ratings exactly. Corrections recompute forward | PASS | **PASS** — enforced structurally by a zero-dependency package ([research.md](./research.md) §9) and a documented function contract ([contracts/rating-engine.md](./contracts/rating-engine.md)). Replay exactness and time invariance are named test obligations |
| **II. Scale-to-zero and cost-capped** | No always-on compute, no NAT, no idle load balancer, no provisioned DB. Budget alarm before first deploy. ≤20 AUD/month. `ap-southeast-2` | PASS | **PASS** — Lambda deliberately kept out of a VPC so no NAT is possible; DynamoDB on-demand; static frontend. Estimated 0.95 AUD/month, under 5% of ceiling. Budget alarm is in the CDK app and is a checked item in [quickstart.md](./quickstart.md) |
| **III. Managed identity, zero hand-rolled auth** | No password hashing, session minting, or reset flows of ours. Authorisation server-side per request; client input untrusted | PASS | **PASS** — Cognito Hosted UI supplies all three. The JWT authorizer validates tokens before our code runs. Role is read from DynamoDB per request, never from a token claim, and the persona switch is never transmitted |
| **IV. Mobile-first, court-ready** | Usable one-handed at 375px; tonight's matches render from cache offline; ≤3 taps per result; desktop is a scaled-up phone | PASS | **PASS** — PWA with a service worker scoped to exactly the two offline-required responses. Tap budget is a success criterion with a validation scenario |
| **V. Admin actions audited and reversible** | Actor, timestamp, before/after on every admin change; visible to affected players; destructive ops are soft deletes | PASS | **PASS** — `AuditEntry` carries `affectedPlayerIds`, indexed for per-player retrieval. Recompute generations are retained rather than deleted, so a correction's history survives |
| **VI. Test-first where the logic lives** | Rating engine and round generation tested before implementation, generated from spec invariants | PASS | **PASS** — ten numbered invariants in [data-model.md](./data-model.md) §6 derived from the spec, not from code. Round generation is feature 002 and out of scope here |
| **VII. Boring, small, singular** | One API, one datastore, one frontend. No microservices, event bus, queues, cache, or GraphQL. Justify each new dependency or AWS service | PASS | **PASS** — one Lambda, one table, one static bundle. Nine additions justified in [research.md](./research.md) §12, with an explicit list of what was declined |

**Result: PASS.** No unjustified violations. One item is tracked below because it brushes against a
requirement without breaching it.

## Project Structure

### Documentation (this feature)

```text
specs/001-league-core-slice/
├── plan.md              # This file
├── spec.md              # Feature specification (107 FRs, 8 user stories)
├── research.md          # Phase 0 — technology decisions and cost model
├── data-model.md        # Phase 1 — entities, key schema, access patterns, invariants
├── quickstart.md        # Phase 1 — run, deploy, and 13 validation scenarios
├── contracts/
│   ├── rating-engine.md # Pure-function boundary and purity guarantees
│   └── http-api.md      # Routes, auth rules, status codes
├── checklists/
│   └── requirements.md  # Spec quality checklist, 16/16
└── tasks.md             # Phase 2 — created by /speckit-tasks, not by this command
```

### Source Code (repository root)

```text
infra/                        # AWS CDK app — the only place infrastructure is defined
├── bin/shuttle-hub.ts
└── lib/
    ├── data-stack.ts         # DynamoDB table + GSI
    ├── auth-stack.ts         # Cognito user pool, Hosted UI, app client
    ├── api-stack.ts          # HTTP API, JWT authorizer, Lambda
    ├── web-stack.ts          # S3 bucket, CloudFront distribution
    └── ops-stack.ts          # Budget alarm at 20 AUD, log retention

packages/
├── rating-engine/            # PURE. Zero runtime dependencies — enforced by package.json
│   ├── src/
│   │   ├── rate-match.ts
│   │   └── replay-season.ts
│   └── tests/
│       ├── golden/           # Readable JSON season fixtures
│       └── properties/       # fast-check invariant tests
└── contracts/                # Shared TypeScript types + zod schemas, used by api and web

apps/
├── api/                      # ONE Lambda, all routes
│   ├── src/
│   │   ├── handler.ts        # Router
│   │   ├── auth/             # Role lookup, per-request authorisation
│   │   ├── http/             # Zod boundary validation, error envelope
│   │   ├── routes/           # One module per resource group
│   │   ├── repository/       # DynamoDB access, single-table key construction
│   │   └── services/         # Ledger append, recompute orchestration, waitlist promotion
│   └── tests/                # Security, projection, and cascade tests
└── web/                      # React + Vite PWA
    └── src/
        ├── routes/           # Dashboard, standings, board, session, admin
        ├── components/
        ├── lib/              # Timezone and formatting helpers
        ├── offline/          # Service worker registration and staleness marking
        └── api/              # Typed client generated from packages/contracts
```

**Structure Decision**: A pnpm workspace monorepo. This satisfies Principle VII's "one deployable
API, one datastore, one frontend" — `apps/api` and `apps/web` are the only deployables, and
`packages/*` are compile-time libraries rather than services.

The split of `packages/rating-engine` from `apps/api` is deliberate and is the one piece of structure
worth defending. Principle I's purity requirement becomes mechanically enforceable when the engine
lives in a package whose `dependencies` block is empty: it cannot reach for the AWS SDK or a clock,
because neither is resolvable from inside it. That converts a code-review convention into a build
error, on the one module where a silent violation would be most expensive and least visible.

## Complexity Tracking

> One item. Not a violation, but close enough to a requirement's wording to record.

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| `SeasonRating` projection alongside rating events | FR-073 says a current rating must be "the value carried by their most recent RatingEvent, never a separately maintained running total". Standings need 40 players' current ratings in one query; deriving each from its event history means 40 queries per page load | Reading the latest event per player on every standings load is the literal implementation, and it is genuinely slower and chattier for no correctness benefit. The projection is written **only** inside the same transaction as the event that produces it, so it cannot drift, and it is rebuilt wholesale on recompute. Invariant 1 in [data-model.md](./data-model.md) §6 asserts projection equals latest event after every mutating operation, making the equivalence a test rather than a promise |

## Phase status

- [x] **Phase 0** — Research complete. All technical unknowns resolved; no NEEDS CLARIFICATION remains
- [x] **Phase 1** — Design complete. Data model, both contracts, and quickstart generated
- [x] Constitution re-checked post-design — PASS
- [ ] **Phase 2** — Task breakdown, via `/speckit-tasks`
