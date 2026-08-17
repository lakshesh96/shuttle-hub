# Quickstart & Validation Guide: League Core Slice

How to run this feature locally, deploy it, and prove it works. Written to be followed by someone
who has just cloned the repository.

---

## Prerequisites

- Node.js 22+ and pnpm
- An AWS account with credentials for `ap-southeast-2`
- AWS CDK v2 (`pnpm dlx cdk`)

---

## Local development

```bash
pnpm install
pnpm dev            # Vite dev server + API on a local port against DynamoDB Local
pnpm test           # everything
pnpm test:engine    # rating engine only — no AWS, no network, runs in about a second
```

The rating engine has no AWS dependency by construction, so `pnpm test:engine` works on a plane. If
it ever needs credentials, something has been imported that Principle I forbids.

---

## Deploy

```bash
export AWS_PROFILE=lakshesh-personal-shuttle-hub   # NOT the default profile; see note below
pnpm install

cd infra
pnpm exec cdk bootstrap aws://611651385338/ap-southeast-2 \
  -c alertEmail=<you@example.com>                  # first time only
pnpm exec cdk deploy --all -c alertEmail=<you@example.com>
```

**Profile matters.** The shell environment sets `AWS_PROFILE` to a different project's profile, which
overrides the `default` in `~/.aws/config`. Confirm before deploying:

```bash
aws sts get-caller-identity   # must show arn:aws:iam::611651385338:user/shuttle-hub
```

**`alertEmail` is required context** and is deliberately not committed — the CDK app throws without it.

The stacks create the Cognito pool, the DynamoDB table, the Lambda, the HTTP API, the S3 bucket and
CloudFront distribution, **and the AWS Budget alarm** — the alarm is not optional and not a follow-up
task. Deploy `ShuttleHubOps` first and alone; a budget created after the resources it guards has
already missed its chance.

**Verify before anything else:**

```bash
aws budgets describe-budgets --account-id 611651385338 \
  --query 'Budgets[?BudgetName==`shuttle-hub-monthly-ceiling`]'
```

Expect a `COST` / `MONTHLY` budget of **12 USD** with four notifications (actual at 50/80/100%,
forecast at 100%). Twelve USD is the 20 AUD constitutional ceiling converted at a pessimistic
0.60 rate — AWS Budgets only accepts the account's billing currency, and rounding down means the
alarm fires before the ceiling rather than after. If no budget exists, stop and fix the stack.
Deploying without it violates Principle II.

---

## Validation scenarios

Each maps to a user story. Run them in order — later ones depend on earlier state.

### V1 — Privacy boundary (US1)

1. Sign up two players, `alice` and `bob`. Promote `alice` to admin via the CDK-seeded bootstrap admin.
2. As `bob`, `GET /players/<alice-id>`.

**Expect**: no `email` or `phone` key in the JSON body. Not `null`, not empty — absent. Check the raw
response, not the rendered page; the point of FR-005 is that the data never leaves the server.

3. As `bob`, `POST /players/<bob-id>/role` with `{"role":"admin"}`.

**Expect**: `403`.

### V2 — Persona switch is not a permission (US1)

As `alice` (admin), switch to Player view in the interface, then issue an admin write.

**Expect**: it succeeds. The switch is presentation only (FR-012). Then forge the same request as
`bob` with any client-side persona flag you like.

**Expect**: `403`.

### V3 — Settings lock (US2)

Create a season, edit `kFactor` — succeeds. Record one match result. Edit `kFactor` again.

**Expect**: `409`, season settings locked (FR-016).

### V4 — Placeholder, play, retroactive confirm (US3)

This is the highest-value scenario in the feature.

1. Create a brand-new player `carol` and join her to the season. **Expect**: `status: unconfirmed`, a
   task in `GET /tasks`.
2. Put `carol` in a match and score it. **Expect**: the match rates using 50.0 for her, and four
   rating events are written.
3. Note every participant's rating.
4. `POST /tasks/confirm` with `carol` at 72.

**Expect**: her placeholder is replaced, the match is recomputed, and **the other three players'
ratings change too** — that last part is the whole point. A recompute that only fixes `carol` is a
failing test.

5. `GET /seasons/{id}/players/carol/ratings`.

**Expect**: the current generation shows the recomputed history; the superseded generation is
retained but not returned.

### V5 — Batch seeding (US3)

Create ten new players, join them all, then confirm six of ten in one `POST /tasks/confirm`.

**Expect**: six applied, four still open (FR-044).

### V6 — Engine invariants (US4)

```bash
pnpm test:engine
```

**Expect**: green, including the golden-file season replay and every property test. Specifically
confirm the suite covers: a 21–16 and a 21–0 between evenly matched sides producing identical deltas;
a narrow loss to a much stronger side gaining rating; zero-sum before volatility; and a replay run
twice at different wall-clock times producing identical output.

### V7 — Session close (US4)

1. Score every match in a session. **Expect**: the session closes by itself, points winner finalised.
2. In a second session, leave three matches unscored and `POST /sessions/{id}/close`.

**Expect**: `409` naming the three matches. Retry with `?force=true`.

**Expect**: closes, no rating events for the unscored matches, and **no rating changes at all from
the close itself** (FR-026).

### V8 — Schedule board (US5)

Open `GET /sessions/{id}/board` as a player on a bye.

**Expect**: all courts and their players, plus the viewer's own bye status. Then, with the board
open, have the admin post the next round.

**Expect**: the board does **not** change until refreshed. That is the specified behaviour, not a bug
— polling and push were both rejected on 2026-08-18.

### V9 — Offline (US5)

Load the session, enable airplane mode, reload the page.

**Expect**: matches for tonight still render, marked stale.

### V10 — Waitlist (US6)

Capacity 4, register 6, withdraw one registered player.

**Expect**: positions 5 and 6 waitlisted in registration order; on withdrawal, position 5 promotes
automatically (FR-029).

### V11 — Correction cascade (US7)

Record three sessions. Correct a score in the first.

**Expect**: every rating from that match forward is recomputed, `GET /audit/me` shows the correction
for each affected player, and a full replay reproduces the recomputed values exactly (SC-004).

### V12 — Player-entered scores (US8)

1. As a player in a match, `PUT /matches/{id}/result`. **Expect**: `200`, attributed to them.
2. As a player *not* in that match, try the same. **Expect**: `403`.
3. As a player, try `PUT /matches/{id}/outcome` with a walkover. **Expect**: `403` — admin-only.
4. Close the session, then have a player try to amend. **Expect**: `403`.

### V12b — Session closes with zero admin score entry (SC-014)

Run a whole session in which all four players on every court enter their own scores and the admin
enters none.

**Expect**: the session closes automatically on the last player-entered result, the points winner is
finalised, and the admin's only involvement was creating the session and the rounds.

### V13 — Cost

After a week of real use:

```bash
aws ce get-cost-and-usage --time-period Start=<...>,End=<...> \
  --granularity MONTHLY --metrics UnblendedCost
```

**Expect**: tracking well under 20 AUD/month. Research estimated ~0.95. If it is above 5, something
is wrong — check for a NAT Gateway, a provisioned table, or log retention left at never-expire.

### V14 — Load (SC-010)

Drive 25 concurrent clients against the deployed stack, mixing result entry and dashboard reads.

**Expect**: p95 under 2 seconds for both. This is the only scenario that needs the deployed
environment rather than local — Lambda concurrency and DynamoDB on-demand behaviour do not reproduce
against a local table.

---

## Definition of done

- [ ] All fifteen scenarios pass
- [ ] `pnpm test` green, including engine golden files and property tests
- [ ] Budget alarm exists in the deployed account
- [ ] No AWS resource exists that is not in the CDK app — a hand-created resource is a bug
- [ ] Every screen usable one-handed at 375px
- [ ] Deploy from a clean account succeeds in one command
