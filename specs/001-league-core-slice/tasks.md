---

description: "Task list for feature 001 — League Core Slice"
---

# Tasks: League Core Slice

**Input**: Design documents from `/specs/001-league-core-slice/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/)

**Tests**: Test tasks appear **only for the rating engine**, where constitution Principle VI makes
them mandatory and test-first. Everywhere else Principle VI is explicit — "tests are encouraged but
not gated. CRUD screens do not need a test pyramid" — so no test tasks are generated for routine
routes and forms. A handful of targeted tests appear where a requirement is security-critical or
where a bug would be silent; each is called out.

**Organization**: Grouped by user story so each can be implemented, tested, and demonstrated
independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel — different files, no dependency on incomplete work
- **[Story]**: Which user story the task serves (US1–US8)

## Path Conventions

Monorepo per [plan.md](./plan.md): `infra/`, `packages/rating-engine/`, `packages/contracts/`,
`apps/api/`, `apps/web/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Workspace, toolchain, and the structural guard that keeps the rating engine pure

- [x] T001 Initialize pnpm workspace at repo root — `pnpm-workspace.yaml`, root `package.json`, `.nvmrc` pinning Node 22
- [x] T002 [P] Shared TypeScript config in `tsconfig.base.json` with strict mode enabled
- [x] T003 [P] ESLint and Prettier configuration in `eslint.config.js` and `.prettierrc`
- [x] T004 [P] Vitest workspace config in `vitest.workspace.ts`, exposing a `test:engine` project that runs only `packages/rating-engine`
- [x] T005 Create package skeletons with their `package.json` files: `packages/rating-engine/`, `packages/contracts/`, `apps/api/`, `apps/web/`, `infra/`
- [x] T006 [P] Declare an empty `dependencies` block in `packages/rating-engine/package.json`, and add a guard test in `packages/rating-engine/tests/purity.test.ts` asserting the block stays empty — this is what makes Principle I structural rather than advisory
- [x] T007 [P] Root scripts in `package.json`: `dev`, `build`, `test`, `test:engine`, `lint`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infrastructure, the API skeleton, and the rating engine

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

**Why the rating engine is here rather than in a story**: it has zero dependencies on the rest of the
system, six of the eight stories need it, and Principle VI requires its tests written before its
implementation. Building it first — in parallel with the infrastructure — means every later story
computes against something already proven.

### Rating engine — TEST FIRST (Principle VI, non-negotiable)

> **Write T008–T010 first and confirm they FAIL before writing T011–T013.**

- [ ] T008 [P] Author golden-file fixtures — a full simulated season as readable JSON in `packages/rating-engine/tests/golden/season-01.json`, with expected per-match deltas hand-derived from `badminton_rating_algorithm.md`
- [ ] T009 [P] Write the failing golden-file replay test in `packages/rating-engine/tests/golden.test.ts`
- [ ] T010 [P] Write failing property tests with `fast-check` in `packages/rating-engine/tests/properties/invariants.test.ts` covering: zero-sum before volatility, cap saturation, expectation monotonicity, underdog gain on a narrow loss, volatility ordering, 0–100 clamping, and time invariance
- [ ] T011 Implement engine types in `packages/rating-engine/src/types.ts` per [contracts/rating-engine.md](./contracts/rating-engine.md)
- [ ] T012 Implement `rateMatch` in `packages/rating-engine/src/rate-match.ts` — differential form `δ = (A−B) − D_E`, clamp δ to `±marginCap`, apply each player's own volatility multiplier, clamp results to 0–100 and flag `clamped`
- [ ] T013 Implement `replaySeason` in `packages/rating-engine/src/replay-season.ts` as a fold over an ordered ledger
- [ ] T014 Confirm every test under `packages/rating-engine/tests/` passes and that `pnpm test:engine` runs with no network and no credentials

### Infrastructure

- [x] T015 [P] CDK app scaffold in `infra/bin/shuttle-hub.ts` and `infra/cdk.json`, pinned to `ap-southeast-2`
- [ ] T016 [P] DynamoDB table `shuttle-hub` with `gsi1`, on-demand billing, point-in-time recovery, in `infra/lib/data-stack.ts`
- [ ] T017 [P] Cognito user pool, Hosted UI domain, and app client in `infra/lib/auth-stack.ts`
- [x] T018 [P] **AWS Budget alarm** in `infra/lib/ops-stack.ts` — Principle II requires this to exist before the first deploy, so it is not a follow-up. Deployed 2026-08-18 as 12 USD, the 20 AUD ceiling converted at a pessimistic rate because AWS Budgets accepts only the account's billing currency
- [ ] T019 HTTP API, Cognito JWT authorizer, and the single Lambda in `infra/lib/api-stack.ts` (depends on T016, T017), with the Lambda log group set to 14-day retention — CloudWatch defaults to never-expire, which is how small projects develop a slow leak
- [ ] T020 [P] S3 bucket and CloudFront distribution in `infra/lib/web-stack.ts`

### Shared contracts

- [ ] T021 [P] Zod schemas and derived TypeScript types for every entity in `packages/contracts/src/`, matching [data-model.md](./data-model.md) §2, including 0–100 bounds on any admin-supplied rating and a refusal of tied match scores

### API foundation

- [ ] T022 Lambda entry point and router in `apps/api/src/handler.ts`
- [ ] T023 DynamoDB client and single-table key builders in `apps/api/src/repository/client.ts` and `apps/api/src/repository/keys.ts`, implementing the key schema in [data-model.md](./data-model.md) §3
- [ ] T024 Per-request authorisation in `apps/api/src/auth/authorize.ts` — resolve `playerId` from the JWT `sub`, then read the role from DynamoDB. The role must never be read from a token claim
- [ ] T025 [P] Request validation and error envelope in `apps/api/src/http/validate.ts` and `apps/api/src/http/errors.ts`, with the status-code semantics in [contracts/http-api.md](./contracts/http-api.md)
- [ ] T026 [P] Audit writer in `apps/api/src/services/audit.ts`, recording actor, timestamp, before, after, and `affectedPlayerIds`

### Web foundation

- [ ] T027 [P] Vite and React app shell with a 375px-first layout in `apps/web/src/App.tsx` and `apps/web/index.html`
- [ ] T028 [P] Cognito Hosted UI redirect flow and token storage in `apps/web/src/auth/`
- [ ] T029 [P] Typed API client generated from `packages/contracts` in `apps/web/src/api/client.ts`

**Checkpoint**: Deployable skeleton with a proven rating engine. User stories can now begin.

---

## Phase 3: User Story 1 — Accounts, Roles, and the Persona Switch (Priority: P1) 🎯

**Goal**: Authenticated accounts with two roles, contact details visible only to their owner and to
admins, and an admin who can flip between running the night and playing in it.

**Independent Test**: Create two players and one admin. Verify the second player cannot see the
first's email or phone anywhere in the payload, verify the admin can, verify no self-grant of admin,
and verify the persona switch changes the view without changing permissions.

- [ ] T030 [P] [US1] Player repository in `apps/api/src/repository/players.ts`
- [ ] T031 [US1] Display-name uniqueness via a `TransactWriteItems` conditional put on the `NAME#<lower>` lock item, in `apps/api/src/services/players.ts`
- [ ] T032 [US1] `GET /me` and `PATCH /me` in `apps/api/src/routes/me.ts`
- [ ] T033 [US1] `GET /players` and `GET /players/{id}` in `apps/api/src/routes/players.ts`, with contact fields **omitted server-side** for anyone who is neither owner nor admin
- [ ] T034 [US1] `POST /players/{id}/role` in `apps/api/src/routes/players.ts`, refusing self-grant
- [ ] T035 [P] [US1] Security test in `apps/api/tests/privacy.test.ts` asserting `email` and `phone` are absent from the serialised response for a non-admin viewer — absent, not null
- [ ] T036 [P] [US1] Security test in `apps/api/tests/authorization.test.ts` asserting a forged role claim or persona flag in a request grants nothing
- [ ] T037 [US1] Persona switch component in `apps/web/src/components/PersonaSwitch.tsx` — client view state only, never sent to the server, and not rendered at all for a non-admin account
- [ ] T038 [US1] Player view and Admin view route shells in `apps/web/src/routes/`, with the active persona unambiguous on screen

**Checkpoint**: Login works, the privacy boundary holds, and personas switch.

---

## Phase 4: User Story 2 — Season and Session Setup (Priority: P2)

**Goal**: An admin creates a season carrying its rating settings, then schedules sessions inside it.

**Independent Test**: Create a season with full settings and a session under it. Edit a setting
before any result — accepted. Record a result, edit again — refused.

- [ ] T039 [P] [US2] Season repository in `apps/api/src/repository/seasons.ts`
- [ ] T040 [P] [US2] Session repository in `apps/api/src/repository/sessions.ts`
- [ ] T041 [US2] `POST /seasons`, `GET /seasons`, `GET /seasons/{id}` in `apps/api/src/routes/seasons.ts`
- [ ] T042 [US2] `PATCH /seasons/{id}/settings` in `apps/api/src/routes/seasons.ts`, returning `409` once `settingsLocked` is true
- [ ] T043 [US2] `POST /seasons/{id}/sessions` and `GET /seasons/{id}/sessions` in `apps/api/src/routes/sessions.ts`
- [ ] T044 [P] [US2] UTC storage and `Australia/Sydney` display helpers in `apps/web/src/lib/time.ts`
- [ ] T045 [US2] Admin season and session forms in `apps/web/src/routes/admin/`

**Checkpoint**: Seasons and sessions exist, settings lock at the right moment.

---

## Phase 5: User Story 3 — Give Every Player a Rating to Start From (Priority: P3)

**Goal**: Ratings carry forward between seasons. A newcomer plays immediately at the 50.0
placeholder while a task waits; confirming it retroactively recomputes every match they appeared in.

**Independent Test**: Join a new player, verify unconfirmed plus an open task, play and score a
match, then confirm a different rating and verify the **other three players' ratings also change**.

- [ ] T046 [P] [US3] Append-only ledger repository in `apps/api/src/repository/ledger.ts`, with a monotonic sequence per season
- [ ] T047 [P] [US3] SeasonRating projection repository in `apps/api/src/repository/season-ratings.ts`
- [ ] T048 [P] [US3] RatingEvent repository in `apps/api/src/repository/rating-events.ts`, with generation-scoped reads
- [ ] T049 [US3] Join-season service in `apps/api/src/services/join-season.ts` — carry a prior rating forward, or mark unconfirmed and raise a task
- [ ] T050 [P] [US3] AdminTask repository and `GET /tasks` in `apps/api/src/repository/tasks.ts` and `apps/api/src/routes/tasks.ts`
- [ ] T051 [US3] Recompute orchestrator in `apps/api/src/services/recompute.ts` — replay the ledger through the engine, write a new generation, advance the season pointer, never mutate a prior generation
- [ ] T052 [US3] `POST /tasks/confirm` in `apps/api/src/routes/tasks.ts`, accepting a **batch** and applying only the filled entries, each with its own rating event, audit entry, and retroactive recompute
- [ ] T053 [US3] `PUT /seasons/{id}/players/{playerId}/rating` override in `apps/api/src/routes/ratings.ts` — forward-only, never retroactive
- [ ] T054 [US3] Placeholder substitution at the engine call site in `apps/api/src/services/rating.ts` — the caller supplies 50.0 for an unconfirmed player; the engine has no concept of confirmation
- [ ] T055 [P] [US3] Invariant test in `apps/api/tests/projection.test.ts` asserting `SeasonRating.rating` equals the latest rating event in the current generation after every mutating operation — this is the guard the Complexity Tracking entry depends on
- [ ] T056 [P] [US3] Test in `apps/api/tests/retroactive-confirm.test.ts` asserting a confirmation corrects opponents' and partners' ratings, not only the confirmed player's
- [ ] T057 [US3] Admin task queue UI in `apps/web/src/routes/admin/tasks.tsx`, supporting many ratings entered on one screen and saved together

**Checkpoint**: Nobody is ever blocked from a court, and a late confirmation leaves the history correct.

---

## Phase 6: User Story 4 — Record a Round: Pairings, Results, and Rating Updates (Priority: P4)

**Goal**: An admin enters pairings and scores; every completed match moves four ratings; the session
closes when the last score lands or when the admin force-finishes.

**Independent Test**: Enter one match and one result with four attendees, verify four rating events
obeying the engine invariants, and verify a full replay reproduces the same ratings.

- [ ] T058 [P] [US4] Round and Match repositories in `apps/api/src/repository/rounds.ts` and `apps/api/src/repository/matches.ts`
- [ ] T059 [US4] `POST /sessions/{id}/rounds` in `apps/api/src/routes/rounds.ts`, refusing a duplicate player in a round, a non-attendee, or fewer than four attendees, and recording byes
- [ ] T060 [US4] `PUT /matches/{id}/result` in `apps/api/src/routes/matches.ts` — refuse a tied score, append to the ledger, call the engine, and write four rating events plus their projections in **one transaction**
- [ ] T061 [US4] `PUT /matches/{id}/outcome` in `apps/api/src/routes/matches.ts` for walkover, retirement, and abandonment — admin only, records attendance, writes no rating event, does not advance provisional counts
- [ ] T062 [US4] Auto-close on the last recorded result in `apps/api/src/services/session-lifecycle.ts`, finalising the points winner and attendance and refusing any new round once closed
- [ ] T063 [US4] `POST /sessions/{id}/close` in `apps/api/src/routes/sessions.ts` — `409` listing every unscored match unless `?force=true`
- [ ] T064 [US4] `POST /sessions/{id}/reopen` in `apps/api/src/routes/sessions.ts`, audited
- [ ] T065 [US4] Round entry and result entry UI in `apps/web/src/routes/admin/session.tsx`, at no more than three taps per result
- [ ] T066 [P] [US4] Test in `apps/api/tests/session-close.test.ts` asserting closing a session changes no rating — every rating was written when its result was entered

**Checkpoint**: A full night can be recorded and rated.

---

## Phase 7: User Story 5 — See Where I Stand (Priority: P5)

**Goal**: A player sees their rating, trend, record, and matches. Everyone sees the leaderboard, the
session points winner, and a shared schedule board.

**Independent Test**: Seed a known rating history and verify the dashboard reports it correctly, and
that season standings and session points winner read as two distinct answers.

- [ ] T067 [P] [US5] `GET /seasons/{id}/standings` in `apps/api/src/routes/standings.ts`, returning rating, win/loss record, and matches played, with provisional and unconfirmed flags
- [ ] T068 [P] [US5] `GET /sessions/{id}/points` in `apps/api/src/routes/sessions.ts` for the session points winner
- [ ] T069 [P] [US5] `GET /sessions/{id}/board` in `apps/api/src/routes/sessions.ts`, reading the current round from the server on every call
- [ ] T070 [US5] Player dashboard in `apps/web/src/routes/dashboard.tsx` — rating, trend direction and size, record, upcoming matches, recent results. An unconfirmed player sees their rating presented as a placeholder awaiting admin confirmation, distinct from the provisional badge
- [ ] T071 [US5] Standings UI in `apps/web/src/routes/standings.tsx`, with trend and win/loss conveyed by more than colour
- [ ] T072 [US5] Schedule board UI in `apps/web/src/routes/board.tsx` — every court and every player, no polling and no open connection
- [ ] T073 [US5] Service worker caching for the board and tonight's matches in `apps/web/src/offline/`, marking cached responses stale in the interface

**Checkpoint**: The league feels like a league.

---

## Phase 8: User Story 6 — Self-Serve Registration and Waitlist (Priority: P6)

**Goal**: Players sign themselves up; a full session waitlists and auto-promotes.

**Independent Test**: Capacity 4, register 6, withdraw one — position 5 promotes automatically.

- [ ] T074 [P] [US6] Registration repository in `apps/api/src/repository/registrations.ts`
- [ ] T075 [US6] `POST /sessions/{id}/registrations` and `DELETE /sessions/{id}/registrations/me` in `apps/api/src/routes/registrations.ts`, assigning `registered` or `waitlisted` by capacity
- [ ] T076 [US6] Waitlist auto-promotion on withdrawal in `apps/api/src/services/waitlist.ts`, ordered by registration time
- [ ] T077 [US6] Admin attendee management in `apps/api/src/routes/registrations.ts` — add walk-ups after registration closes, mark `attended` or `no_show`
- [ ] T078 [US6] Registration UI in `apps/web/src/routes/session.tsx`

**Checkpoint**: The organiser is no longer the sign-up bottleneck.

---

## Phase 9: User Story 7 — Correct a Mistake, Visibly (Priority: P7)

**Goal**: An admin corrects a historical result; everything after it recomputes; affected players
can see why their rating moved.

**Independent Test**: Record three sessions, correct a score in the first, verify every subsequent
rating recomputes and a full replay reproduces the corrected values exactly.

- [ ] T079 [US7] Result correction in `apps/api/src/routes/matches.ts` — append a superseding ledger entry, then run the recompute orchestrator from T051. **Both actor paths use this service**: an admin correcting an old result and a player amending their own match while the session is open produce the same recompute and the same audit trail, differing only in who is recorded as actor
- [ ] T080 [US7] Soft delete for sessions, registrations, and results in `apps/api/src/repository/`, so nothing a player can see disappears without a trace
- [ ] T081 [US7] Optimistic concurrency on session and match writes in `apps/api/src/repository/`, returning `409` with the current value on a version mismatch
- [ ] T082 [P] [US7] `GET /audit/me` and `GET /audit` in `apps/api/src/routes/audit.ts`
- [ ] T083 [US7] Rating-change visibility in `apps/web/src/routes/dashboard.tsx`, showing an affected player why their rating changed — covering admin corrections, overrides, and seeding recomputes alike
- [ ] T084 [P] [US7] Test in `apps/api/tests/correction-cascade.test.ts` asserting a correction propagates to every affected rating and that a replay reproduces the recomputed values

**Checkpoint**: Admin power over the standings is visible rather than merely well-intentioned.

---

## Phase 10: User Story 8 — Players Enter Their Own Scores (Priority: P8)

**Goal**: Any of the four players on a court enters the score themselves, with no confirmation step.

**Independent Test**: As a player in the match, enter a score and see it attributed. As a player not
in the match, be refused.

**Droppable**: this story is a pure addition on top of the admin entry path in US4. If the feature
runs long, this is the one to cut without touching anything else.

- [ ] T085 [US8] Extend the authorisation check on `PUT /matches/{id}/result` in `apps/api/src/auth/authorize.ts` to permit the four assigned players, verified server-side against the match
- [ ] T086 [US8] Refuse player amendment once the session is closed in `apps/api/src/routes/matches.ts` — only an admin may change it thereafter
- [ ] T087 [US8] Show who entered each result and when in `apps/web/src/routes/session.tsx`
- [ ] T088 [US8] Player-facing score entry in `apps/web/src/routes/match.tsx`, reachable from a player's own match
- [ ] T089 [P] [US8] Test in `apps/api/tests/player-scoring.test.ts` asserting a non-participant is refused and that walkover marking stays admin-only

**Checkpoint**: The admin no longer types twenty-four scores a night.

---

## Phase 11: Polish & Cross-Cutting Concerns

- [ ] T090 [P] Accessibility pass to WCAG 2.1 AA across `apps/web/src/` — contrast, touch target sizes, no meaning by colour alone
- [ ] T091 [P] One-handed 375px audit across registration, round entry, dashboard, standings, and board in `apps/web/src/`
- [ ] T092 Deploy to `ap-southeast-2` and verify the Budget alarm exists with `aws budgets describe-budgets`, per [quickstart.md](./quickstart.md)
- [ ] T093 Run every validation scenario V1–V14 in [quickstart.md](./quickstart.md)
- [ ] T094 [P] Write `README.md` at repo root with the deploy runbook and local development instructions
- [ ] T095 Check actual spend against the 0.95 AUD/month estimate after one week of real use, per [quickstart.md](./quickstart.md) V13
- [ ] T096 Switch the budget in `infra/lib/ops-stack.ts` from unfiltered to a `TagKeyValue` filter on `project$shuttle-hub`, once `aws ce update-cost-allocation-tags-status` succeeds and cost data has populated — the account is shared, so the unfiltered budget currently over-counts
- [ ] T097 Verify SC-010 with a load check against the deployed stack — 25 concurrent clients driving result entry and dashboard reads, asserting p95 under 2 seconds, scripted in `infra/scripts/loadcheck.ts`

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: no dependencies, start immediately
- **Foundational (Phase 2)**: depends on Setup — **blocks every user story**
- **User Stories (Phases 3–10)**: all depend on Foundational, then proceed in priority order or in
  parallel across people
- **Polish (Phase 11)**: depends on whichever stories are being shipped

### Story dependencies

Most stories are independent once Foundational is done. Three real edges:

- **US4 depends on US3** — a match cannot be rated until every player has a rating to compute
  against, whether carried forward or a placeholder
- **US7 depends on US3** — correction reuses the recompute orchestrator built in T051
- **US8 depends on US4** — it extends the result route rather than creating one

US1, US2, US5, and US6 have no cross-story dependencies.

### Within each story

Repositories → services → routes → UI. Where a security or silent-bug risk exists, the test task is
marked [P] and can be written alongside.

### Parallel opportunities

- T002, T003, T004 in Setup
- The entire rating engine track (T008–T014) runs alongside the entire infrastructure track
  (T015–T021) — different packages, no shared files
- T015–T018 and T020 are independent CDK stacks
- Within stories: T030/T035/T036, T039/T040/T044, T046/T047/T048/T050, T067/T068/T069

---

## Parallel Example: Phase 2

```bash
# Two independent tracks, no shared files:

# Track A — rating engine, test-first
Task: "Author golden-file fixtures in packages/rating-engine/tests/golden/season-01.json"
Task: "Write failing golden-file replay test in packages/rating-engine/tests/golden.test.ts"
Task: "Write failing property tests in packages/rating-engine/tests/properties/invariants.test.ts"

# Track B — infrastructure
Task: "DynamoDB table and GSI in infra/lib/data-stack.ts"
Task: "Cognito user pool in infra/lib/auth-stack.ts"
Task: "Budget alarm at 20 AUD in infra/lib/ops-stack.ts"
Task: "S3 and CloudFront in infra/lib/web-stack.ts"
```

---

## Implementation Strategy

### First increment

Phase 1 → Phase 2 → Phase 3 (US1). That gives a deployed, authenticated app with the privacy
boundary enforced and a proven rating engine sitting behind it.

### First *demonstrable* increment

US1 alone is not something you can take to a Thursday night. The smallest slice that runs a real
session is **US1 + US2 + US3 + US4** — accounts, a season, ratings that exist, and a night that can
be recorded and rated. Stop there and use it for a week before building US5 onward; the brief's whole
argument for feature 001 is validating the rating engine against real results before more is built on
top of it.

### Incremental delivery after that

1. **US5** — dashboard, standings, board. This is what makes people open the app between sessions
2. **US6** — self-serve registration, removing the sign-up bottleneck
3. **US7** — corrections and audit, needed before anyone trusts the standings
4. **US8** — player-entered scores, the largest single reduction in admin work, and droppable

### Parallel team strategy

With more than one person, the natural split after Foundational is one person on the rating
lifecycle chain (US3 → US4 → US7, which share the recompute orchestrator) and another on the
independent read and registration stories (US1, US2, US5, US6).

---

## Notes

- Commit after each task or logical group
- [P] means different files and no dependency on incomplete work
- Engine tests must be written and failing before T011
- The Budget alarm (T018) is not optional and not deferrable — deploying without it violates
  Principle II
- Stop at any checkpoint to validate a story independently
