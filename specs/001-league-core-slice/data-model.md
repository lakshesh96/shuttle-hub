# Phase 1 Data Model: League Core Slice

**Date**: 2026-08-18 | **Storage**: DynamoDB, single table, on-demand

One table named `shuttle-hub`, partition key `pk`, sort key `sk`, one global secondary index `gsi1`
on `gsi1pk` / `gsi1sk`. Single-table design is chosen because every access pattern below is known up
front and the whole dataset is small enough that the awkward ones are resolved by fetching a handful
of items and sorting in memory rather than by adding indexes.

---

## 1. The two-layer rating design

This is the part worth reading before the table.

**Layer 1 — the ledger.** An append-only, strictly ordered log of everything that can change a
rating: a match result, a rating seeding, an admin override. Ledger entries are never modified. A
correction appends a new entry that supersedes an earlier one by id.

**Layer 2 — rating events.** The computed output of replaying the ledger. Written in **generations**.
A recompute never touches the previous generation; it writes generation *n+1* and advances the
season's `currentGeneration` pointer. Old generations are retained so a player can see that their
rating changed because of an admin correction.

Consequently:

- Replay means: read the ledger in order, fold the pure engine over it, write a new generation.
- "Current rating" means: the rating carried by the latest rating event **in the current generation**.
- Nothing is ever mutated, satisfying FR-072, while FR-101's recompute-from-a-point still works.

**The `SeasonRating` projection.** Reading standings by walking every player's event history would be
40 queries. Instead each `SeasonRating` item caches the current value and is written **inside the
same transaction** as the rating event that produced it. It is a projection, not an independently
maintained counter — it cannot drift, because it is never written on its own. See the Complexity
Tracking note in `plan.md`, and the invariant test in §6 below that enforces it.

---

## 2. Entities

### Player

Identity comes from Cognito; `playerId` **is** the Cognito `sub`. No separate user table, no mapping.

| Field | Type | Notes |
|---|---|---|
| `playerId` | string | Cognito `sub` |
| `displayName` | string | Unique league-wide, case-insensitive (FR-008) |
| `email` | string | Required. Visible only to owner and admins (FR-005) |
| `phone` | string? | Optional. Same visibility rule |
| `role` | `player` \| `admin` | Authorisation source of truth. Read server-side per request |
| `createdAt` | ISO 8601 UTC | |

Display-name uniqueness uses the standard DynamoDB lock-item pattern: a `TransactWriteItems`
containing a conditional put on `pk = NAME#<lowercased>` that fails if the item exists. Renaming is a
delete-plus-put in one transaction.

### Season

| Field | Type | Notes |
|---|---|---|
| `seasonId` | string | |
| `name`, `startDate`, `endDate` | | |
| `settings` | object | `scaleFactor` 2.0, `kFactor` 0.5, `marginCap` 5, `volatilityMultiplier` 2.0, `provisionalThreshold` 5, `pointsToWin` 21 |
| `settingsLocked` | boolean | Set true by the first recorded result (FR-016). No unlock path |
| `currentGeneration` | number | Rating event generation pointer |
| `ledgerSeq` | number | Monotonic counter for ledger ordering |

There is deliberately **no starting-rating setting** (FR-015).

### SeasonRating — projection

| Field | Type | Notes |
|---|---|---|
| `seasonId`, `playerId` | string | |
| `rating` | number | 0–100, one decimal place |
| `status` | `unconfirmed` \| `confirmed` | `unconfirmed` means playing at the 50.0 placeholder |
| `completedMatches` | number | Drives provisional status; walkovers do not increment (FR-084) |
| `wins`, `losses` | number | For the standings row (FR-093) |
| `generation` | number | Must equal the season's `currentGeneration` to be read |

`isProvisional` is derived, not stored: `completedMatches < settings.provisionalThreshold`.

### Session

| Field | Type | Notes |
|---|---|---|
| `sessionId`, `seasonId` | string | |
| `startsAtUtc` | ISO 8601 UTC | Stored UTC, displayed `Australia/Sydney` (FR-019) |
| `venue`, `courtCount`, `capacity` | | |
| `registrationOpensAt`, `registrationClosesAt` | ISO 8601 UTC | |
| `state` | `scheduled` \| `in_progress` \| `closed` | |
| `closedAt`, `closedBy`, `forceFinished` | | `forceFinished` true when closed with matches still unscored |
| `version` | number | Optimistic concurrency |

### Registration

| Field | Type | Notes |
|---|---|---|
| `sessionId`, `playerId` | | |
| `state` | `registered` \| `waitlisted` \| `withdrawn` \| `attended` \| `no_show` | |
| `registeredAt` | ISO 8601 UTC | Waitlist ordering key (FR-029) |

### Round

| Field | Type | Notes |
|---|---|---|
| `sessionId`, `roundNumber` | | |
| `byePlayerIds` | string[] | Stored rather than derived, because FR-054 requires byes be recorded |

### Match

The result is embedded rather than a separate item — it is one-to-one with the match and always read
with it.

| Field | Type | Notes |
|---|---|---|
| `sessionId`, `roundNumber`, `court` | | |
| `sideA`, `sideB` | `[playerId, playerId]` | Exactly two each. A Side is not an entity (FR-055) |
| `result` | object? | `null` until scored |
| `result.pointsA`, `result.pointsB` | number | Must differ (FR-058) |
| `result.outcome` | `played` \| `walkover` \| `retired` \| `abandoned` | Non-`played` values are admin-only (FR-066) |
| `result.recordedBy`, `result.recordedAt` | | Player or admin (FR-060) |
| `version` | number | Optimistic concurrency (FR-105) |

### LedgerEntry

| Field | Type | Notes |
|---|---|---|
| `seasonId`, `seq` | number | Zero-padded for lexical sort |
| `kind` | `match_result` \| `seeding` \| `override` | |
| `payload` | object | The inputs the engine needs, and nothing else |
| `actorId`, `recordedAt` | | |
| `supersedesSeq` | number? | Set when this entry corrects an earlier one |

### RatingEvent

| Field | Type | Notes |
|---|---|---|
| `seasonId`, `playerId`, `generation`, `seq` | | |
| `ratingBefore`, `ratingAfter`, `delta` | number | |
| `reason` | `match` \| `seeding` \| `override` \| `recompute` | |
| `matchRef` | string? | Present when `reason = match` |
| `actingAdminId` | string? | Present for seeding and override (FR-041, FR-046) |
| `clamped` | boolean | True when the value hit a scale boundary (FR-086) |
| `computedAt` | ISO 8601 UTC | Audit only. **Never an input to the maths** (FR-087) |

### AdminTask

| Field | Type | Notes |
|---|---|---|
| `taskId`, `kind` | | Only `seed_rating` exists in this feature |
| `seasonId`, `playerId` | | |
| `status` | `open` \| `done` | |
| `createdAt`, `closedAt`, `closedBy` | | |

### AuditEntry

| Field | Type | Notes |
|---|---|---|
| `auditId`, `targetType`, `targetId` | | |
| `actorId`, `at` | | |
| `before`, `after` | object | |
| `affectedPlayerIds` | string[] | Drives "visible to affected players" (FR-103) |

---

## 3. Key schema

| Entity | `pk` | `sk` | `gsi1pk` | `gsi1sk` |
|---|---|---|---|---|
| Player | `PLAYER#<playerId>` | `PROFILE` | `PLAYERS` | `NAME#<lower>` |
| DisplayName lock | `NAME#<lower>` | `LOCK` | — | — |
| Season | `SEASON#<seasonId>` | `META` | `SEASONS` | `START#<startDate>` |
| SeasonRating | `SEASON#<seasonId>` | `RATING#<playerId>` | `PLAYER#<playerId>` | `SEASON#<seasonId>` |
| Session | `SESSION#<sessionId>` | `META` | `SEASON#<seasonId>` | `SESSION#<startsAtUtc>` |
| Registration | `SESSION#<sessionId>` | `REG#<playerId>` | `PLAYER#<playerId>` | `REG#<startsAtUtc>` |
| Round | `SESSION#<sessionId>` | `ROUND#<nnn>` | — | — |
| Match | `SESSION#<sessionId>` | `MATCH#<nnn>#<court>` | — | — |
| LedgerEntry | `LEDGER#<seasonId>` | `<seq:012d>` | — | — |
| RatingEvent | `RE#<seasonId>#<playerId>` | `<gen:04d>#<seq:012d>` | — | — |
| AdminTask | `TASK#<taskId>` | `META` | `TASKS#<status>` | `<createdAt>` |
| AuditEntry | `AUDIT#<targetType>#<targetId>` | `<at>#<auditId>` | `PLAYER#<playerId>` | `AUDIT#<at>` |

Zero-padding on sequence and round numbers exists so DynamoDB's lexical sort matches numeric order.

---

## 4. Access patterns

| # | Need | Query |
|---|---|---|
| 1 | Authenticate → load role | `GetItem pk=PLAYER#<sub>, sk=PROFILE` |
| 2 | List players | `Query gsi1 gsi1pk=PLAYERS` |
| 3 | Claim a display name | `TransactWriteItems` with conditional put on `NAME#<lower>` |
| 4 | Season standings | `Query pk=SEASON#<id>, sk begins_with RATING#` → ~40 items, sort by rating in memory |
| 5 | One player's rating | `GetItem pk=SEASON#<id>, sk=RATING#<playerId>` |
| 6 | A player's rating history | `Query pk=RE#<season>#<player>, sk begins_with <currentGen>` |
| 7 | Latest rating event | Same, `ScanIndexForward=false, Limit=1` |
| 8 | Sessions in a season | `Query gsi1 gsi1pk=SEASON#<id>, gsi1sk begins_with SESSION#` |
| 9 | Everything about a session | `Query pk=SESSION#<id>` — meta, registrations, rounds, and matches in one call |
| 10 | A player's upcoming sessions | `Query gsi1 gsi1pk=PLAYER#<id>, gsi1sk begins_with REG#` |
| 11 | Replay a season | `Query pk=LEDGER#<seasonId>` ascending |
| 12 | Open admin tasks | `Query gsi1 gsi1pk=TASKS#open` |
| 13 | Audit for a player | `Query gsi1 gsi1pk=PLAYER#<id>, gsi1sk begins_with AUDIT#` |

Pattern 9 is why the session is the partition: the schedule board, the round entry screen, and the
session summary each need the whole night, and each gets it in a single query.

---

## 5. State transitions

**Session**

```
scheduled ──first round created──> in_progress ──all matches scored──> closed
                                        │                                │
                                        └──admin force-finish───────────>│
                                                                         │
                                   <────────admin reopen (audited)───────┘
```

Force-finish requires a confirmation naming every unscored match (FR-022). Reopening is audited
(FR-025) and returns the session to `in_progress`.

**Registration**

```
                    ┌── capacity available ──> registered ──┬──> withdrawn ──> (promotes waitlist head)
player registers ───┤                              │        ├──> attended
                    └── at capacity ──> waitlisted─┘        └──> no_show
                                             │
                                    (auto-promote on a withdrawal while registration is open)
```

**SeasonRating**

```
                       ┌── prior rating exists ──> confirmed (carried forward, no task)
player joins season ───┤
                       └── no prior rating ──────> unconfirmed (plays at 50.0, task raised)
                                                        │
                                          admin confirms │──> confirmed + retroactive recompute
```

---

## 6. Invariants to enforce in tests

Derived from the constitution and the spec. These are assertions, not aspirations.

1. **Projection agreement** — for every player in every season, `SeasonRating.rating` equals the
   `ratingAfter` of their latest rating event in the current generation. Asserted after every
   mutating operation. This is what makes the projection safe under FR-073.
2. **Replay exactness** — folding the engine over the ledger from scratch reproduces every current
   rating bit-for-bit (FR-075, SC-004).
3. **Time invariance** — replaying the same ledger at two different wall-clock times produces
   identical output (FR-087).
4. **Zero-sum** — the base delta gained by one side equals the base delta lost by the other, before
   volatility is applied (FR-078).
5. **Margin cap** — between evenly matched sides, every scoreline from 21–16 to 21–0 produces an
   identical delta (FR-088).
6. **Walkovers are inert** — no rating event, no change to `completedMatches` (FR-084).
7. **Scale bounds** — no rating is ever stored outside 0–100, and any clamp is flagged on the event
   (FR-086).
8. **One rating per player per season** (FR-070).
9. **Exactly four rating events per played match** (FR-071).
10. **No orphan generations** — every rating event readable through the current-generation path
    belongs to that generation.

---

## 7. Volume

| Item type | Per season (~20 sessions) |
|---|---|
| Players | ~40 |
| Sessions | ~20 |
| Matches | ~960 (6 courts × 8 rounds × 20) |
| Ledger entries | ~1,000 |
| Rating events | ~3,840 per generation |
| Total items | well under 10,000 |

Under 10MB. DynamoDB's free tier includes 25GB of storage, so storage cost is zero and stays zero
even with a handful of retained recompute generations.
