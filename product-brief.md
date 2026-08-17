# Product Brief — SmashLeague

> **What this file is:** the human-authored input to Spec Driven Development. Nothing here is a
> technical decision. It is *what* and *why* only. Spec Kit turns this into `spec.md`
> (via `/speckit.specify`), then `plan.md` decides the *how*.
>
> **Status:** DRAFT v0.3 — remaining open questions are marked `[NEEDS CLARIFICATION]` and
> collected at the end of §6.7. Resolve them here or let `/speckit-clarify` interrogate you
> about them.
>
> **Companion file:** the rating maths lives in
> [`badminton_rating_algorithm.md`](badminton_rating_algorithm.md) and is not restated here.

### Decisions log

| Date | Decision | Consequence |
|---|---|---|
| 2026-08-17 | **Doubles only.** No singles support. | A `Side` is always exactly two players. Simplifies the schema; complicates the rating maths. |
| 2026-08-17 | **Ratings are per player, never per pair.** | Every match produces two `RatingEvent`s per side. |
| 2026-08-17 | **Americano format — partners rotate every round.** | Match generation is a constrained rotation problem, not a fixture list. Promoted to its own feature (002). |
| 2026-08-17 | **Score margin counts.** Points for and against feed the rating, not just win/loss. | Requires a custom rating function; see §6. Raises a farming risk — see §6.4, now unmitigated by the chosen algorithm. |
| 2026-08-17 | **Cost splitting deferred out of v1.** | The app calculates no money in MVP. Existing manual process continues. |
| 2026-08-17 | **Rating algorithm chosen: DUPR-style, defined in [`badminton_rating_algorithm.md`](badminton_rating_algorithm.md).** | The formula is no longer an open research question. That file is the single source of truth; §6.2 and §6.5 defer to it and must not restate it. |
| 2026-08-17 | **Rating scale is 0–100**, per the algorithm. | Replaces the earlier Elo-style four-digit examples throughout this brief. |
| 2026-08-17 | **Cross-season rating: carry the previous rating forward.** Where none exists, an admin seeds it by hand. | Removes the "everyone resets" option. Creates the admin seeding queue below. |
| 2026-08-17 | **No automatic starting rating.** Every player's first rating in the system is set by an admin from a pending-task queue. | New admin surface. A player cannot be assigned to a match until seeded. Matches the algorithm's "Cold Start" seeding step. |
| 2026-08-17 | **Admins hold two personas and switch between them.** | The admin portal and the player app are one account with a toggle, not two logins. |
| 2026-08-17 | **No time decay.** The algorithm's half-life weighting of older matches is removed. | Rating is a function of results only, never of elapsed time. Satisfies constitution Principle I; timestamps remain audit-only. |
| 2026-08-17 | **An unconfirmed player plays at the midpoint (50.0)** rather than being blocked. Confirmation is retroactive and triggers a recompute. | Reverses the earlier "cannot be assigned" rule. The night never waits on an admin, and a bad placeholder cannot permanently contaminate opponents' ratings. |
| 2026-08-17 | **Margin farming mitigated by capping the performance delta** at ±5 by default, as a season setting. | Between equals, every result from 21–16 to 21–0 rates identically. Costs some convergence speed for badly-seeded players. |
| 2026-08-17 | **Performance delta computes from the point differential**, not from absolute points against a clamped expected score. | Fixes a non-zero-sum bug where the two teams disagreed about the same match. |
| 2026-08-18 | **Sessions close when every match has a result**, or early by admin force-finish with a warning naming the missing scores. | Gives one unambiguous moment when the night is settled. Ratings still compute per match, not at close. |
| 2026-08-18 | **Schedule board added to MVP.** Live updating deferred to a runtime discussion. | Everyone can see every court, not just their own match. |
| 2026-08-18 | **Trophies deferred to post-MVP.** | Criteria get chosen against real data rather than guessed at. |
| 2026-08-18 | **Player score entry promoted into MVP**, without opponent confirmation. | Removes the biggest slice of admin work on the night. Entries are trusted, attributed, and correctable; the dispute protocol stays deferred. |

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
- Only an admin can seed a player's first rating (§6.6) or override an existing one (§6.7).

### 3.1 One account, two personas

An admin is not a separate kind of user with a separate login. It is a player who has been granted
extra powers, and they need both experiences constantly — they run the night *and* play in it.

- A single account carries both personas. There is no second set of credentials.
- The app has a visible switch between **Player view** and **Admin view**, and the current persona
  is unambiguous at a glance. Switching never requires logging out.
- Player view for an admin is exactly the player experience, with no admin affordances leaking in.
  If an admin wants to check what a normal player sees, Player view is a faithful answer.
- The switch is a **presentation** concern only. It is never a security boundary: authorisation is
  decided server-side from the account's actual role, so being in Player view does not revoke admin
  rights and being in Admin view does not grant them. A non-admin account has no switch at all.

*Rationale:* the organiser is standing on court between rounds. Making them log out to see their own
next match is exactly the friction this app exists to remove.

## 4. Scope

### 4.1 MVP — must exist for the app to be worth using

1. **Accounts** — sign up, log in, password reset. Two roles: Player, Admin. Every admin is also a
   player, and switches between the two personas from a single account (§3.1).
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
   round, derived from doubles results including points for and against. The algorithm is defined
   in [`badminton_rating_algorithm.md`](badminton_rating_algorithm.md); see §6.2.
9. **Player dashboard** — my rating (and its trend), my win/loss record, my upcoming matches,
   my recent results.
10. **Standings** — a season leaderboard visible to all logged-in users.
11. **Admin task queue** — a pending-work list on the admin portal. In MVP it holds exactly one
    kind of task: seed the initial rating for a player who has joined a season without one (§6.6).
12. **Persona switch (admin)** — one account, two views. An admin flips between the admin portal
    and their own player experience without logging out (§3.1).
13. **Manual rating override (admin)** — an admin can set any player's rating directly. Every
    override is audited and visible to the affected player (§6.7).
14. **Session close** — a session closes automatically once every match has a result. An admin can
    also force-finish early; the app warns them and names the matches still missing a score, then
    settles the session on what was entered. Ratings are computed per match as results land, never
    batched to close.
15. **Schedule board** — a shared view of the current round showing every court, the four players on
    each, and who is sitting out. Visible to all logged-in users, not just your own matches. It
    renders on load and refresh and does not update itself; see §4.3.
16. **Leaderboard with stats** — the season standings show rating, win/loss record, and matches
    played per player, not rating alone.
17. **Player score entry** — any of the four players on a court can enter or amend their own match's
    score while the session is open, with no confirmation step. Admin entry remains as the fallback.
    Promoted out of §4.2 on 2026-08-18; the confirmation-and-dispute protocol stays deferred.

### 4.2 Next — valuable, deliberately after MVP

- **Opponent confirmation for player-submitted results.** Players entering their own scores moved
  into MVP on 2026-08-18 (§4.1 item 17), but in its trusting form: no confirmation step, entries
  attributed and correctable. What remains deferred is the protocol — who must agree before a score
  counts, and what happens when the two sides disagree. Worth building only if trust turns out not
  to be enough, which in a fifteen-person group it probably is.
- **Trophies and achievements.** An awards section denoted with emoji, keyed to criteria such as most
  wins, biggest upset, longest streak, most improved. Deliberately parked until the MVP is running so
  the criteria can be chosen against real session data instead of guessed at.
- **A self-updating schedule board.** Decided against on 2026-08-18 after weighing it. Server push
  would mean holding twenty-five open connections for two hours a week, which is the always-on
  compute Principle II exists to prevent. Polling every few seconds would fight both the bad-venue-wifi
  reality and the offline-cache requirement, to solve a problem nobody has measured. The board renders
  on load and refresh; there is a natural refresh moment when your game ends and you pick your phone
  up. Revisit if players are seen walking to the wrong court — polling is a small change, and the board
  is specified so it stays small.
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

- **Player** — a person with an account. Display names are unique across the league, compared
  case-insensitively, so a standings row or a court assignment names exactly one person.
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
  must be reproducible by replaying results in order. Not every event comes from a match — seeding
  (§6.6) and admin override (§6.7) both write one, distinguished by `reason`.
- **SeasonRating** — a player's rating within one season. A player has at most one per season. Until
  it is carried forward or confirmed by an admin (§6.6) the player is **unconfirmed**: they play
  normally and the engine uses the 50.0 midpoint as a placeholder, which confirmation later replaces
  retroactively.
- **AdminTask** — a unit of pending admin work, surfaced as a queue in the admin portal. In MVP the
  only kind is "seed this player's rating". A task names the player and the season, is created by
  the system, and is closed by an admin acting on it.

## 6. Format, rotation, and rating

**Settled:** doubles only, Americano-style rotating partners, individual player ratings, and score
margin feeds the rating.

> **The rating formula is no longer an open question.** It is defined in
> **[`badminton_rating_algorithm.md`](badminton_rating_algorithm.md)** — a DUPR-style,
> point-differential-versus-expectation model on a **0–100 scale**. That file is the single source
> of truth for the maths. This section describes only the *behaviour the product must exhibit
> around* it, and deliberately does not restate the formula: two copies of an algorithm is one copy
> too many. Where this brief and that file disagree, that file wins and this brief is the bug.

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

Behaviour the product must exhibit. The maths behind it lives in the algorithm file.

- Every player holds at most one rating per season. There is **no automatic starting rating** — a
  player's first rating is either carried forward or seeded by an admin (§6.6).
- A side's strength is the arithmetic mean of its two members' current ratings, per the algorithm's
  Team Rating.
- After each completed match, **all four players receive a `RatingEvent`**. The base delta is
  computed once for the side and applied to both its members; it is then scaled per player by that
  player's own volatility multiplier, so a newcomer moves further than their established partner
  off the same result. *(This resolves the partner-delta question the earlier draft left open: the
  base delta is identical, the applied delta is not.)*
- The change is driven by how the **actual point difference** compared to the **expected point
  difference** implied by the two sides' ratings. Beating a stronger pair moves more than beating a
  weaker one, and losing narrowly to a strong pair can still gain rating.
- Newcomers are **provisional** for their first 5 completed matches, during which the algorithm's
  volatility multiplier makes their rating move faster. Provisional status is visible wherever the
  rating is shown, so nobody reads a volatile new rating as gospel.
- Walkovers, retirements, and abandoned matches record attendance but produce no `RatingEvent`, and
  do not advance the provisional match count.
- Ratings do **not** decay for absence. Missing three weeks costs you nothing. **Settled 2026-08-17:**
  the algorithm's half-life weighting of older matches has been removed. A rating is a function of
  results only, never of how long ago they happened, so recomputing tomorrow with no new matches
  gives the identical answer. Timestamps are stored for audit, ordering, and replay, and are never
  an input to the maths.

### 6.3 What the leaderboard shows

Two distinct things, and conflating them will cause arguments:

- **Season standings** — ordered by rating. This is the "who is good" answer.
- **Session winner** — the traditional Americano answer: cumulative points won on the night.
  A player can win the night and lose rating, and that is correct and should be visible.

### 6.4 Margin farming — the risk we accepted

Letting margin count means a player facing a much weaker pair is incentivised to run up the score
rather than keep the game friendly, which is socially corrosive in exactly the setting this app
serves.

**Settled 2026-08-17: the performance delta is capped.** Point differential versus expectation is
the whole rating signal, so uncapped, every extra point of margin would be worth rating right up to
21–0 — between evenly matched teams a blowout would be worth ten times a close win. The algorithm
now clamps the performance delta `δ` to ±`δ_max`, defaulting to 5, before it reaches the rating.

The practical effect: between two evenly matched pairs, every result from 21–16 down to 21–0 moves
the rating by the same amount. There is nothing to gain from a cruel scoreline.

The cap is applied to the *difference* between actual and expected, not to the raw score margin.
Capping the raw margin alone would let a favourite expected to win by 12 lose rating for winning by
20. See §5 of the algorithm file for the working.

**Known cost, accepted:** a player seeded well below their real level converges more slowly, because
their genuine blowouts are capped like everyone else's. The volatility multiplier absorbs most of it
over their first five matches.

A second fix landed at the same time: the algorithm's performance delta was computing from absolute
points against a clamped expected score, which made the two teams' views of the same match disagree
and the update non-zero-sum. It now works from the point differential.

### 6.5 Season settings the admin must be able to set

These are the algorithm's parameters, exposed per season so they can be tuned without a code
change. Defaults are the algorithm file's recommended values.

| Setting | Default | What it does |
|---|---|---|
| Scale factor `SF` | 2.0 | Rating gap that maps to one point of expected differential |
| K-factor `K` | 0.5 | Maximum rating shift per match |
| Margin cap `δ_max` | 5 | Point-differential overperformance beyond which the score stops mattering |
| Volatility multiplier `V_M` | 2.0 | How much faster a provisional player's rating moves |
| Provisional match threshold | 5 | Completed matches before `V_M` returns to 1.0 |
| Points a game is played to | 21 | The rally-scoring target the expected differential is built on |

There is **no starting-rating setting** — ratings are carried forward or seeded by hand (§6.6).

All are per-season and immutable once the season's first result is recorded. There is no half-life
or decay period setting — time decay was removed from the algorithm on 2026-08-17 (§6.2).

### 6.6 Where a player's first rating comes from

There is no automatic starting rating. When a player joins a season, the system resolves their
rating in this order:

1. **Carry forward.** If the player has a rating from a previous season, that value becomes their
   starting rating in the new season. Nothing is asked of anyone.
2. **Seed by hand.** If they have no prior rating anywhere — a genuinely new player — the system
   creates an **AdminTask** and the player is **unconfirmed** until an admin acts on it. They play in
   the meantime — see below.

While a player is unconfirmed in a season:

- They can register for sessions, appear on attendance lists, and use the whole app.
- **They can play.** An unconfirmed player can be assigned to a match and their results recorded
  normally — the night never waits on an admin.
- For any match they play before confirmation, the engine treats their rating as the **scale
  midpoint, 50.0**. The match rates immediately and everyone else's rating moves as usual.
- They are shown on the standings as unconfirmed, so nobody reads the placeholder as a real rating.
- The admin task stays open until an admin confirms the real value.

**Confirmation is retroactive.** When the admin finally sets the starting rating, it replaces the
50.0 placeholder and every match that player has appeared in is recomputed from their first match
forward — the same machinery a corrected score uses (§6.7, constitution Principle I). This matters:
without it, a placeholder that was wrong by 30 points would be permanently baked into the rating of
everyone who happened to play them that night.

The admin sees the task the moment it is created, and confirming is a single number on a 0–100 scale
per the algorithm's Cold Start step.

**At launch, everyone is new.** The whole existing group signs up at once, so the queue opens with
thirty or forty tasks in it. The queue therefore lets an admin fill in several ratings on one screen
and save them together — the same tasks, the same audit trail, one pass instead of forty. A partly
filled batch saves what was entered and leaves the rest open. There is no separate bulk-import path:
one screen that handles both the launch batch and the ordinary single newcomer is less to build and
less to explain.

*Rationale:* the earlier draft blocked unconfirmed players from being assigned at all, which is
correct on paper and wrong on a Thursday — it makes a newcomer stand on the sideline because an admin
is mid-game. Defaulting to the midpoint and recomputing on confirmation keeps the court moving and
still converges on the right answer. The midpoint is the least-wrong guess available: it assumes
nothing, and the volatility multiplier moves the newcomer off it fast.

### 6.7 Admin rating override

An admin can set any player's rating directly, at any time, without a match.

- The override writes a `RatingEvent` like any other change, with a reason marking it as an override
  and the actor recorded. It is not a silent edit of a stored number.
- It is visible to the affected player. Constitution Principle V applies without exception: the
  admins compete in this league, so their power over the standings is visible rather than merely
  well-intentioned.
- Subsequent match results continue from the overridden value, and a replay of the season reproduces
  it, because the override is part of the event history rather than a correction to it.

*Rationale:* the seeding guess in §6.6 will sometimes be wrong, ratings drift after long absences,
and data-entry mistakes happen. The escape hatch has to exist. Making it loud is what keeps it
honest.

### Open questions carried into `/speckit-clarify`

**None remaining for the rating engine.** Both questions raised on 2026-08-17 are closed:

- *Half-life decay* — removed. A rating is a function of results only (§6.2).
- *Margin farming* — the performance delta is capped at ±5 by default, as a season setting (§6.4).

The one open decision left in this brief is §6.1's precomputed-versus-live round generation, which
belongs to feature 002 and does not block feature 001.

## 7. Key journeys

1. **New player joins.** Signs up → joins the active season → is **unconfirmed**, and an AdminTask is
   raised → registers for the next session and turns up → plays immediately, rated against the 50.0
   placeholder → an admin confirms their real starting rating from the task queue, and their night is
   recomputed → they carry a "provisional" badge for their first five matches.
2. **Admin runs a week.** Creates the session → registration opens → capacity fills, waitlist forms
   → on the night, generates round 1 → enters results → generates round 2 from updated ratings →
   closes the session → standings and every player's dashboard update.
3. **Admin fixes a mistake.** Corrects a score entered wrong last week → affected ratings are
   recomputed from that point forward → the correction is visible in the audit trail.
4. **Player checks standing.** Opens the app mid-week → sees rating went from 41.2 to 43.8, record
   is 14–9, and next session is Thursday 7pm with registration open.
5. **Admin clears the task queue.** Opens the admin portal → sees three pending "confirm rating"
   tasks from players who joined this week → sets a 0–100 rating for each → the tasks close, and any
   matches those players already played at the 50.0 placeholder are recomputed.
6. **Admin plays in their own session.** Enters round 2's results in Admin view → flips the persona
   switch to Player view → sees their own next match and their updated rating exactly as any other
   player would → flips back to run round 3.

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
- No player is ever kept off a court waiting for an admin. A newcomer plays the night they arrive,
  and confirming their real rating afterwards leaves every affected rating correct.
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
Read product-brief.md, badminton_rating_algorithm.md and .specify/memory/constitution.md
in full, then specify feature 001: the league core slice.

In scope: player and admin accounts with role-based access and the persona switch (§3.1);
admin creates a season with its rating settings (§6.5) and sessions with venue, date, court
count and capacity; players register for and withdraw from a session with automatic
waitlisting; rating carry-forward and the admin seeding task queue (§6.6); admin rating
override (§6.7); an admin manually enters each round's doubles pairings and final scores;
every completed match writes RatingEvents for all four players per the behaviour in §6.2 and
the algorithm file; each player sees their rating, its trend, win/loss record and upcoming
matches; all logged-in users see season standings ordered by rating and the session points
winner separately (§6.3).

Out of scope for this feature: automated round generation (feature 002), notifications,
cost splitting, player-submitted results, singles.

Doubles only — a side is always exactly two players and is never itself a rated entity.

Do not choose frameworks, databases or AWS services. The rating formula IS fixed — it is
badminton_rating_algorithm.md — so specify the rating engine's required *behaviour* and its
invariants as testable acceptance criteria against that file, without restating the maths in
the spec. Where the brief marks [NEEDS CLARIFICATION], carry the marker into the spec rather
than guessing. Then list the questions you need answered before this spec is implementable.
```

## Appendix — rating formula

**Superseded.** This appendix previously carried two candidate Elo-derived shapes as input to
`research.md`. The formula is now decided and lives in
**[`badminton_rating_algorithm.md`](badminton_rating_algorithm.md)**: a DUPR-style,
point-differential-versus-expectation model on a 0–100 scale.

Read that file, not this one, for the maths. Constitution Principle I still governs how it is
built — pure function, no I/O, no clock, no randomness, and a golden-file test over a simulated
season — and the two open questions listed at the end of §6.7 must be closed before implementation.
