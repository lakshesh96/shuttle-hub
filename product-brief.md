# Product Brief — SmashLeague

> **What this file is:** the human-authored input to Spec Driven Development. Nothing here is a
> technical decision. It is *what* and *why* only. Spec Kit turns this into `spec.md`
> (via `/speckit.specify`), then `plan.md` decides the *how*.
>
> **Status:** DRAFT v0.2 — remaining open questions are marked `[NEEDS CLARIFICATION]`.
> Resolve them here or let `/speckit.clarify` interrogate you about them.

### Decisions log

| Date | Decision | Consequence |
|---|---|---|
| 2026-08-17 | **Doubles only.** No singles support. | A `Side` is always exactly two players. Simplifies the schema; complicates the rating maths. |
| 2026-08-17 | **Ratings are per player, never per pair.** | Every match produces two `RatingEvent`s per side. |
| 2026-08-17 | **Americano format — partners rotate every round.** | Match generation is a constrained rotation problem, not a fixture list. Promoted to its own feature (002). |
| 2026-08-17 | **Score margin counts.** Points for and against feed the rating, not just win/loss. | Requires a custom rating function; see §6. Raises a farming risk, mitigated in §6.4. |
| 2026-08-17 | **Cost splitting deferred out of v1.** | The app calculates no money in MVP. Existing manual process continues. |

---

## 1. One-liner

A mobile-first web app that runs our casual weekly badminton sessions as a proper league:
admins schedule sessions and enter results, players register and see their rating, record,
and upcoming matches.

## 2. Context and problem

Our weekly badminton group currently runs on a WhatsApp group, memory, and goodwill.
Consequences:

- Attendance for a session is a message thread that has to be manually counted.
- Nobody actually knows who is better than whom — matchups are decided by whoever shouts first,
  so games are frequently lopsided and less fun.
- Results evaporate. There is no history, no record, no bragging rights.
- The organiser is a single point of failure and does a lot of unpaid admin.

The goal is not tournament-grade officiating. The goal is **fair, self-serve, low-friction**:
players sign themselves up, the system produces balanced matches, and everyone can see where
they stand.

## 3. Users and roles

| Role | Who | Needs |
|---|---|---|
| **Player** | Regular and occasional attendees (~10–40 people) | Register for sessions, see my matches, see my rating and record |
| **Admin** | 1–3 organisers | Create seasons and sessions, set capacity, generate matches, enter results, correct mistakes |

Role rules:

- Every admin is also a player (admins play in the sessions they run).
- Admin is granted by an existing admin. There is no self-service escalation.
- A player can only ever see their own contact details; other players are visible by display
  name, record, and rating only.

## 4. Scope

### 4.1 MVP — must exist for the app to be worth using

1. **Accounts** — sign up, log in, password reset. Two roles: Player, Admin.
2. **Player profile** — display name, contact details visible only to the owner and to admins.
3. **Season management (admin)** — create a season with a name, date range, and rating settings.
4. **Session scheduling (admin)** — create a session under a season: date, time, venue, number of
   courts, player capacity, registration open/close times.
5. **Registration (player)** — register for or withdraw from an upcoming session. When a session is
   full, further registrations join a waitlist and are promoted automatically on withdrawal.
6. **Match generation** — for each round, assign registered attendees to courts as rotating doubles
   pairs, balanced by rating (see §6). In MVP an admin may override any generated pairing.
7. **Result entry** — record the final points for both sides of each match. Both the winner and the
   margin are recorded; the margin affects ratings.
8. **Rating engine** — every player holds an individual rating that updates after every completed
   round, derived from doubles results including points for and against.
9. **Player dashboard** — my rating (and its trend), my win/loss record, my upcoming matches,
   my recent results.
10. **Standings** — a season leaderboard visible to all logged-in users.

### 4.2 Next — valuable, deliberately after MVP

- Player-submitted results with opponent confirmation (removes the admin from the loop).
- Cost splitting for courts and shuttles, including part-session attendance.
  *Explicitly deferred out of v1 by decision on 2026-08-17 — the existing manual settlement
  process stays in place until the league core is running.*
- Notifications when registration opens or a waitlist spot frees up.
- Head-to-head records and partner chemistry stats.
- Season archive and end-of-season awards.

### 4.3 Out of scope — say no now, loudly

- Payment processing. The app may *calculate* who owes what; it will never *move money*.
- Public, unauthenticated pages. Everything is behind login.
- Native mobile apps. Mobile web only.
- Multi-tenancy. This runs one club. Not a SaaS.
- Live scoring, ball-by-ball, video, or streaming.
- Court booking with the venue.

## 5. Domain concepts

Deliberately named here so the spec, the plan, and the code all use the same words.

- **Player** — a person with an account.
- **Season** — a bounded run of sessions with one set of rating settings and one leaderboard.
- **Session** — one physical evening of badminton at a venue, belonging to a season.
- **Registration** — a player's intent to attend a session. States: `registered`, `waitlisted`,
  `withdrawn`, `attended`, `no_show`.
- **Round** — a time slice within a session. All courts play simultaneously within a round.
- **Match** — one game on one court in one round, between two sides.
- **Side** — exactly two players. A side is transient: it exists for one match only and is never
  a rated entity in its own right.
- **Result** — the final score of a match, plus who recorded it and when.
- **RatingEvent** — an immutable record of one player's rating changing: match, before, after,
  delta, reason, timestamp. A player's current rating is the latest event, and the whole history
  must be reproducible by replaying results in order.

## 6. Format, rotation, and rating

**Settled:** doubles only, Americano-style rotating partners, individual player ratings, and score
margin feeds the rating. What follows is the *behaviour* the system must exhibit. The exact
formula is an implementation concern for `research.md` / `plan.md`; the appendix carries the
candidate shape.

### 6.1 Rotation behaviour

Each round, every attending player is either on a court or on a bye. With `N` attendees and `C`
courts, `4C` players play and `N − 4C` sit out.

Required invariants, in priority order — the generator MUST satisfy 1–3 and MUST optimise 4–6:

1. No player appears twice in the same round.
2. No player takes two consecutive byes while another player has taken none.
3. By session end, game counts differ by at most one between any two attendees who were present
   for the whole session.
4. No repeated partner until every eligible partner has been used once.
5. Minimise repeated opponents.
6. Minimise the rating gap between the two sides on each court.

**Open decision** `[NEEDS CLARIFICATION]` — precomputed vs. live generation:

- **Precomputed whole-session schedule.** All rounds solved up front. Players see their full night
  in advance. But it cannot use ratings that change during the session, and one late arrival or
  early departure invalidates the rest.
- **Round-by-round generation from live ratings (Mexicano-flavoured).** Each round is generated
  when the previous round's results land, so pairings respond to how the night is actually going,
  and late arrivals and departures are handled for free. Players only see the current round.

Recommendation: **round-by-round**. It composes naturally with "rating updates after every round",
which is already a stated requirement, and it is a far smaller algorithmic problem — a single-round
assignment rather than a whole-session constraint solve. The cost is that nobody can see round 5
during round 2, which for a two-hour casual session is not a real loss. Invariants 3–5 then need
tracking as session-cumulative state rather than being guaranteed by construction.

### 6.2 Rating behaviour

- Every player holds one rating per season. New players start at a configured **starting rating**.
- A side's strength is derived from its two members' current ratings.
- After each match, **both members of a side receive a rating change**. Whether that change is
  identical for both partners, or weighted so the underdog partner gains more, is a
  `[NEEDS CLARIFICATION]`. Recommendation: **identical delta for both partners in v1** — it is
  explainable in one sentence, and with rotating partners the luck of the draw evens out over a
  season. The `RatingEvent` ledger means this can be changed later and the history recomputed.
- The change is a function of: the rating gap between the two sides (expected result), the actual
  result, and the margin (points for and against).
- A larger-than-expected win moves ratings more than an expected one. Beating a stronger pair moves
  more than beating a weaker pair.
- Ratings do **not** decay for absence. Missing three weeks costs you nothing.
- Walkovers, retirements, and abandoned matches record attendance but produce no `RatingEvent`.
- Newcomers are **provisional** for their first `P` completed matches, during which their rating
  moves faster. Provisional status is visible on the leaderboard so nobody reads a volatile new
  rating as gospel.

### 6.3 What the leaderboard shows

Two distinct things, and conflating them will cause arguments:

- **Season standings** — ordered by rating. This is the "who is good" answer.
- **Session winner** — the traditional Americano answer: cumulative points won on the night.
  A player can win the night and lose rating, and that is correct and should be visible.

### 6.4 Margin farming — the risk we accepted

Letting margin count means a player facing a much weaker pair is incentivised to run up the score
rather than keep the game friendly, which is socially corrosive in exactly the setting this app
serves. Mitigations the spec should choose from:

- **Cap the effective margin** at a configured number of points, so 21–5 and 21–2 are treated the
  same. Recommended.
- **Weight margin sub-linearly**, so each extra point of margin counts for less than the last.
- **Weight win/loss more heavily than margin**, via a configurable blend, so margin refines the
  result rather than dominating it. Recommended, with the blend as a season setting so it can be
  tuned without a code change.

### 6.5 Season settings the admin must be able to set

Starting rating; K-factor (and provisional K-factor plus provisional match count `P`); the
win/loss-versus-margin blend weight; the margin cap; and the points a game is played to.
All are per-season and immutable once the season's first result is recorded.

## 7. Key journeys

1. **New player joins.** Signs up → gets a starting rating and a "provisional" badge → registers
   for the next session → sees their round-by-round schedule on their phone at the venue.
2. **Admin runs a week.** Creates the session → registration opens → capacity fills, waitlist forms
   → on the night, generates round 1 → enters results → generates round 2 from updated ratings →
   closes the session → standings and every player's dashboard update.
3. **Admin fixes a mistake.** Corrects a score entered wrong last week → affected ratings are
   recomputed from that point forward → the correction is visible in the audit trail.
4. **Player checks standing.** Opens the app mid-week → sees rating went from 1042 to 1068, record
   is 14–9, and next session is Thursday 7pm with registration open.

## 8. Non-functional expectations

- **Scale:** ~40 registered players, ~25 concurrent on a session night, ~6 courts, ~8 rounds.
  This is a small app and the design must not pretend otherwise.
- **Hosting:** my personal AWS account, Sydney region (`ap-southeast-2`).
- **Cost:** must idle at effectively zero. A hard monthly ceiling is set in the constitution.
- **Devices:** phones first. It gets used standing on a court under bad venue wifi, so the schedule
  view must tolerate a dropped connection.
- **Availability:** best effort. An hour of downtime on a Tuesday is fine.
- **Privacy:** email and phone are visible only to the owning player and to admins.

## 9. Success criteria

- A session runs end to end — registration through final round — without anyone opening WhatsApp
  to ask a logistics question.
- Generating a round for 6 courts takes under 2 seconds, respects every invariant in §6.1, and
  produces no court where the two sides' strengths differ by more than the configured tolerance.
- Over a full session, no attendee plays more than one game more than any other attendee, and no
  partner pairing repeats before every eligible pairing has occurred once.
- Rating history is fully reproducible: replaying all results from scratch yields the exact
  current ratings.
- Admin effort for a session drops to under 5 minutes, excluding result entry.
- Monthly AWS bill stays under the constitutional ceiling.

## 10. Recommended feature slicing for Spec Kit

Spec Kit works best one feature at a time, each on its own branch with its own `spec.md`. Do not
try to specify all of the above as a single feature. Suggested order:

| # | Feature | Why this order |
|---|---|---|
| 001 | `league-core-slice` — auth, roles, season with rating settings, session, registration, **manually entered** pairings and scores, rating engine, player dashboard, standings | A thin vertical slice that is genuinely usable on a Thursday night with the admin doing pairings on paper. Proves the whole stack and, critically, proves the rating engine against real results before any generator depends on it. |
| 002 | `americano-rotation-engine` — automated round-by-round pairing under the §6.1 invariants | The hardest logic in the product. Needs its own spec, its own property tests, and real session data from 001 to validate against. |
| 003 | `waitlist-and-notifications` | Removes the remaining admin nagging. |
| 004 | `stats-and-standings-plus` — head-to-head, partner chemistry, rating trends | Pure read-side; safe to build late. |
| 005 | `cost-splitting` | Deferred out of v1. Only if the existing manual settlement process should be absorbed. |

Note the ordering logic: the rating engine ships in 001 with pairings entered by hand, so that when
the generator arrives in 002 it is optimising against a rating system already validated on real
results. Building the generator first means debugging two unproven systems at once.

---

## Appendix — prompt to paste into `/speckit.specify` for feature 001

```
Read product-brief.md and .specify/memory/constitution.md in full, then specify
feature 001: the league core slice.

In scope: player and admin accounts with role-based access; admin creates a season with its
rating settings (§6.5) and sessions with venue, date, court count and capacity; players
register for and withdraw from a session with automatic waitlisting; an admin manually
enters each round's doubles pairings and final scores; every completed match writes
RatingEvents for all four players per the behaviour in §6.2 and §6.4; each player sees their
rating, its trend, win/loss record and upcoming matches; all logged-in users see season
standings ordered by rating and the session points winner separately (§6.3).

Out of scope for this feature: automated round generation (feature 002), notifications,
cost splitting, player-submitted results, singles.

Doubles only — a side is always exactly two players and is never itself a rated entity.

Do not choose frameworks, databases or AWS services, and do not fix the rating formula —
those belong in the plan and research. Specify the rating engine's required *behaviour* and
its invariants as testable acceptance criteria. Where the brief marks [NEEDS CLARIFICATION],
carry the marker into the spec rather than guessing. Then list the questions you need
answered before this spec is implementable.
```

## Appendix — rating formula candidates (input to `research.md`, not a decision)

Elo remains the sensible base: it is explainable at the pub, needs one number per player, and
handles a rating gap correctly. The custom part is folding in margin. Two shapes worth evaluating:

- **Blended actual score.** Take the Elo expected score from the side rating difference, then set
  the actual score to a weighted blend of the binary outcome and the points ratio — for example
  `actual = w × outcome + (1 − w) × (points_for / (points_for + points_against))`, with the margin
  capped per §6.4. Continuous, easy to reason about, and `w` becomes the tuning dial.
- **Margin-of-victory multiplier.** Keep the actual score binary and scale the resulting delta by a
  sub-linear function of the margin, e.g. `log(1 + capped_margin)` normalised. Keeps win/loss
  strictly primary; margin only amplifies.

Both need the side's rating derived from its two members — mean is the obvious choice, though a
mean weighted toward the stronger player better reflects that a strong player can carry a doubles
game. Worth one experiment against real session data, not a long argument.

Whichever is chosen, principle I of the constitution applies: pure function, no I/O, and a
golden-file test over a simulated season.
