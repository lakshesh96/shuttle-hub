# Feature Specification: League Core Slice

**Feature Branch**: `001-league-core-slice`

**Created**: 2026-08-17

**Last Updated**: 2026-08-18

**Status**: Draft

**Input**: User description: "Read product-brief.md, badminton_rating_algorithm.md and .specify/memory/constitution.md in full, then specify feature 001: the league core slice. In scope: player and admin accounts with role-based access and the persona switch (§3.1); admin creates a season with its rating settings (§6.5) and sessions with venue, date, court count and capacity; players register for and withdraw from a session with automatic waitlisting; rating carry-forward and the admin seeding task queue (§6.6); admin rating override (§6.7); an admin manually enters each round's doubles pairings and final scores; every completed match writes RatingEvents for all four players per the behaviour in §6.2 and the algorithm file; each player sees their rating, its trend, win/loss record and upcoming matches; all logged-in users see season standings ordered by rating and the session points winner separately (§6.3). Out of scope for this feature: automated round generation (feature 002), notifications, cost splitting, player-submitted results, singles. Doubles only — a side is always exactly two players and is never itself a rated entity."

> **The Input above is the original invocation and is partly superseded.** It lists player-submitted
> results as out of scope; they were promoted into scope on 2026-08-18 and are now User Story 8. The
> Clarifications section below and the body of this specification govern. Where they and the Input
> line disagree, the Input line is the stale one.

**Normative references**: the rating formula is `badminton_rating_algorithm.md` and is not restated
here. Governance is `.specify/memory/constitution.md` v1.4.0.

## Clarifications

### Session 2026-08-18

- Q: When is a session finished, and what does finishing it change? → A: A session closes when every match in it has a result. An admin may also force-finish early, which warns them first and names the matches still missing a score.
- Q: Do ratings compute per match, or in a batch when the session closes? → A: Per match, as each result is entered. Closing finalises the session, it does not trigger the maths. Force-finishing simply settles whatever has been entered.
- Q: Is there a shared view of who is playing where, beyond a player's own matches? → A: Yes — a schedule board showing every court and every player for the session.
- Q: Should the schedule board update itself when the admin posts a new round, or does the player refresh? → A: Manual refresh for MVP. Polling and push are both rejected for now — push conflicts with the scale-to-zero rule, and polling fights the bad-venue-wifi and offline-cache requirements for a problem nobody has measured yet. The board must be built so polling can be added later without redesign.
- Q: What does the leaderboard show beyond rating? → A: Rating plus per-player stats — win/loss record and matches played — not rating alone.
- Q: Should trophies or achievement badges be in this feature? → A: No. Captured as a post-MVP backlog item.
- Q: Should players be able to enter their own match scores in this feature, or does that stay deferred? → A: Pulled in, simplified. Any of the four players on a court can enter or amend that match's score while the session is open, with no opponent-confirmation step; admins can correct anything. Added as User Story 8 at the lowest priority so it is droppable. The full confirmation-and-dispute protocol stays deferred.
- Q: At launch, every existing member will be a brand-new player with no rating — how should the admin get through that first batch? → A: The seeding queue supports filling in several pending ratings on one screen and saving them together. No separate import mechanism; the ordinary one-newcomer path is unchanged.
- Q: Must display names be unique? → A: Yes, unique across the league and compared case-insensitively, so a standings row or court assignment names exactly one person.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Accounts, Roles, and the Persona Switch (Priority: P1)

A person joins the league, creates an account, and logs in. They see other players by display name,
record, and rating — never by contact details. An existing admin can grant admin rights to another
player; nobody can grant it to themselves. An admin holds both personas on one account and flips
between running the night and playing in it without logging out.

**Why this priority**: Every other story is gated on knowing who is asking. The privacy boundary is
a constitutional requirement (Principle III) and a legal one under the Australian Privacy Principles,
so it must be correct from the first commit rather than retrofitted.

**Independent Test**: Create two player accounts and one admin. Verify the second player cannot see
the first player's email or phone anywhere in the product, verify the admin can, verify a player
cannot grant themselves the admin role, and verify the admin can switch personas and back.

**Acceptance Scenarios**:

1. **Given** no authenticated session, **When** any page or data request is made, **Then** the request is rejected and no league data is returned.
2. **Given** a logged-in player viewing another player, **When** the profile renders, **Then** display name, record, and rating are shown and email and phone are absent from both the screen and the underlying response.
3. **Given** a logged-in admin viewing any player, **When** the profile renders, **Then** email and phone are visible.
4. **Given** a logged-in player, **When** they attempt an admin-only action by any means including a directly crafted request, **Then** the action is refused server-side.
5. **Given** an existing admin, **When** they grant admin to a player, **Then** that player gains admin rights and the grant is recorded with actor and timestamp.
6. **Given** an admin in Admin view, **When** they use the persona switch, **Then** they see the player experience for their own account without re-authenticating, and the active persona is unambiguous on screen.
7. **Given** an admin in Player view, **When** they issue an admin action, **Then** it succeeds — the persona is a view preference and never revokes a right.
8. **Given** a non-admin player, **When** they forge a request claiming Admin view, **Then** no admin capability is granted and the request is refused server-side.
9. **Given** an admin in Player view, **When** they inspect the interface, **Then** no admin-only affordance is present, so the view is a faithful answer to "what does a normal player see".

---

### User Story 2 - Season and Session Setup (Priority: P2)

An admin creates a season with its rating settings, then schedules the weekly sessions inside it:
date, time, venue, court count, capacity, and when registration opens and closes.

**Why this priority**: Nothing can be recorded without a season to record it against, and the rating
settings must exist before the first result because they become immutable at that moment.

**Independent Test**: Create a season with a full set of rating settings and a session under it.
Verify the settings can be edited freely before any result exists and are refused afterwards.

**Acceptance Scenarios**:

1. **Given** an admin, **When** they create a season with name, start date, end date, and the rating settings in FR-015, **Then** the season is created and is the container for its sessions and its leaderboard.
2. **Given** a season with no recorded results, **When** the admin edits a rating setting, **Then** the change is accepted.
3. **Given** a season whose first result has been recorded, **When** the admin edits any rating setting, **Then** the change is refused with an explanation.
4. **Given** an admin, **When** they create a session with date, start time, venue, court count, capacity, and registration open and close times, **Then** the session appears under its season.
5. **Given** a session created with a Sydney local time, **When** any user views it, **Then** the time displays in `Australia/Sydney` regardless of the viewer's device timezone.

---

### User Story 3 - Give Every Player a Rating to Start From (Priority: P3)

A player joins a season. If they have played before, their rating follows them. If they are new to
the league entirely, they play anyway — rated against a midpoint placeholder — while a task waits in
the admin's queue. When the admin gets to it and types the real number, the placeholder is replaced
and the matches already played are recomputed.

**Why this priority**: Every match depends on all four players having a rating to compute against,
so this gates the engine. Getting it wrong in either direction hurts: block the newcomer and they
stand on the sideline on a Thursday, or let a bad placeholder stand and it is permanently baked into
the rating of everyone who played them.

**Independent Test**: Create a brand-new player, join them to a season, verify they are unconfirmed
and a task exists, play them in a match and verify it rates at the 50.0 placeholder, then confirm a
different rating and verify that match and every rating it touched is recomputed. Separately, join a
returning player to a new season and verify their previous rating carries forward with no task.

**Acceptance Scenarios**:

1. **Given** a player with a rating in a previous season, **When** they join a new season, **Then** their previous rating becomes their starting rating in the new season and no admin task is created.
2. **Given** a player with no rating in any season, **When** they join a season, **Then** they are unconfirmed in that season and an admin task naming the player and the season is created.
3. **Given** an unconfirmed player, **When** they use the app, **Then** they can register for sessions and appear on attendance lists normally.
4. **Given** an unconfirmed player, **When** an admin assigns them to a match and records a result, **Then** the match is rated normally using 50.0 as that player's rating, and all four players receive RatingEvents.
5. **Given** an unconfirmed player, **When** anyone views the season standings, **Then** that player appears, flagged as unconfirmed.
6. **Given** pending tasks, **When** an admin opens the admin portal, **Then** the tasks are listed as pending work and remain listed until confirmed.
7. **Given** an unconfirmed player who has already played three matches at the placeholder, **When** the admin confirms a starting rating of 72, **Then** the placeholder is replaced, all three matches are recomputed from the first one forward, every opponent's and partner's affected rating is corrected, and a RatingEvent records the acting admin and a reason of seeding.
8. **Given** forty pending seed tasks at league launch, **When** the admin fills in ratings for all forty on one screen and saves, **Then** all forty are applied in a single pass, each with its own RatingEvent and audit entry.
9. **Given** a batch of ten pending tasks, **When** the admin fills in six and saves, **Then** the six are applied and the remaining four stay open as tasks.
10. **Given** a session in progress and a walk-up newcomer, **When** the admin adds them as an attendee, **Then** they can be put on a court immediately and a task is raised for later.
11. **Given** any player, **When** an admin overrides their rating directly without a match, **Then** a RatingEvent is written recording the acting admin and a reason of override, the affected player can see it, and subsequent match results continue from the new value.
12. **Given** a season containing a placeholder, a later confirmation, and an override, **When** the season's events are replayed from scratch, **Then** the replayed ratings match current ratings exactly.
13. **Given** a completed season, **When** the ratings are recomputed weeks later with no new events, **Then** every value is identical — no rating moves with the passage of time.

---

### User Story 4 - Record a Round: Manual Pairings, Results, and Rating Updates (Priority: P4)

On the night, the admin assigns attendees to courts as doubles pairs on paper, types those pairings
in, plays the round, and enters the final scores. Every completed match moves all four players'
ratings according to the algorithm.

**Why this priority**: This is the heart of the product and the riskiest logic in it. Shipping the
rating engine here — with pairings entered by hand — validates it against real results before
feature 002's generator is built on top of it.

**Independent Test**: With a season and four attendees, enter one match and one result. Verify four
RatingEvents are written, that the deltas obey the invariants in FR-076 to FR-084, and that replaying
the season from scratch reproduces the same ratings.

**Acceptance Scenarios**:

1. **Given** a session with eight attendees and two courts, **When** the admin creates a round and assigns four attendees to each court as two sides of two, **Then** the round holds two matches and no attendee appears twice.
2. **Given** a round in progress, **When** the admin assigns a player already placed on another court in that round, **Then** the assignment is refused.
3. **Given** a round in progress, **When** the admin assigns someone who is not an attendee of the session, **Then** the assignment is refused.
4. **Given** ten attendees and two courts, **When** a round is created with eight players on court, **Then** the remaining two are recorded as being on a bye for that round.
5. **Given** a match with both sides assigned, **When** the admin records the final points for each side, **Then** exactly four RatingEvents are written, one per participating player.
6. **Given** two otherwise identical matches, **When** one is won against a higher-rated side and one against a lower-rated side, **Then** the win against the higher-rated side produces the larger rating gain.
7. **Given** a heavily out-rated side, **When** they lose by a margin far narrower than their rating gap predicts, **Then** their ratings increase despite the loss.
8. **Given** two evenly matched sides and a season margin cap of 5, **When** one match finishes 21–16 and another 21–0, **Then** both produce the identical rating change.
9. **Given** any completed match, **When** the rating changes are computed, **Then** the base delta gained by the winning side equals the base delta lost by the losing side.
10. **Given** a match, **When** it is marked a walkover, retirement, or abandonment, **Then** attendance is recorded, no RatingEvent is written, and no player's provisional match count advances.
11. **Given** a provisional player and an established player receiving the same match result, **When** ratings update, **Then** the provisional player's rating moves further.
12. **Given** a completed season of results, **When** all events are replayed in order, **Then** every player's final rating matches their current rating exactly.
13. **Given** a session in which the last outstanding match has just had its result entered, **When** that result is saved, **Then** the session closes automatically and its points winner is finalised.
14. **Given** a session with three matches still missing scores, **When** an admin force-finishes it, **Then** they are warned first and shown which three matches are missing, and on confirming, the session closes on the results already entered with no rating written for the missing matches.
15. **Given** a session being closed, **When** the close completes, **Then** no rating changes as a result of the close itself — every rating was already written when its match result was entered.
16. **Given** a closed session, **When** an admin reopens it, **Then** the reopening is recorded with actor and timestamp and rounds can be added again.

---

### User Story 5 - See Where I Stand (Priority: P5)

A player opens the app mid-week and sees their rating and which way it is moving, their win/loss
record, their upcoming matches, and their recent results. Everyone can see the season leaderboard,
and separately, who won a given night on points.

**Why this priority**: This is the payoff that makes the league feel like a league. It is pure
read-side, so it is safe to build once the write path in P4 produces trustworthy data.

**Independent Test**: Seed a player with a known rating history and verify the dashboard reports
the correct current rating, trend, and record, and that the season standings and the session points
winner are presented as two distinct answers.

**Acceptance Scenarios**:

1. **Given** a player whose rating went from 41.2 to 43.8, **When** they open their dashboard, **Then** they see the current rating, the direction and size of the change, their win/loss record, their upcoming matches, and their recent results.
2. **Given** any logged-in user, **When** they open the season standings, **Then** all rated players in that season are listed ordered by rating descending, with provisional players flagged as provisional.
3. **Given** a completed session, **When** any logged-in user views it, **Then** the session points winner — cumulative points won on the night — is shown separately from and not conflated with the season standings.
4. **Given** a player who won the night on points but lost rating, **When** they view the session and the standings, **Then** both facts are visible and neither contradicts the other.
5. **Given** a phone with no network connectivity, **When** the player opens their matches for tonight, **Then** the view renders from cache.
6. **Given** an unconfirmed player, **When** they open their dashboard, **Then** their rating is presented as a placeholder awaiting admin confirmation rather than as a settled value.
7. **Given** a viewer who cannot distinguish colours, **When** they read a rating trend or a win/loss result, **Then** the meaning is available without relying on colour.
8. **Given** a session with three courts in play, **When** any logged-in user opens the schedule board, **Then** they see all three courts with the four players on each, plus who is sitting out — not only their own match.
9. **Given** a schedule board that was open when the admin entered the next round, **When** the viewer refreshes, **Then** the new round is shown.
10. **Given** any logged-in user, **When** they open the standings, **Then** each player's row shows rating, win/loss record, and matches played.

---

### User Story 6 - Self-Serve Registration and Waitlist (Priority: P6)

Players sign themselves up for an upcoming session. When it is full, further sign-ups join a
waitlist and are promoted automatically when someone withdraws.

**Why this priority**: This is the story that removes the organiser as a bottleneck, but the league
still runs without it — an admin can add attendees directly, which is what P4 assumes. Deferrable
without blocking a usable Thursday night.

**Independent Test**: Set a session capacity of 4, register 6 players, verify positions 5 and 6 are
waitlisted in order, withdraw a registered player, and verify player 5 is promoted automatically.

**Acceptance Scenarios**:

1. **Given** a session with registration open and spare capacity, **When** a player registers, **Then** their registration is `registered`.
2. **Given** a session at capacity, **When** a player registers, **Then** their registration is `waitlisted` and their position reflects when they registered.
3. **Given** a session at capacity with a waitlist, **When** a registered player withdraws while registration is open, **Then** the longest-waiting waitlisted player is promoted to `registered` automatically.
4. **Given** a session whose registration close time has passed, **When** a player attempts to register, **Then** the attempt is refused.
5. **Given** a session whose registration has closed, **When** an admin adds a walk-up attendee, **Then** the attendee is added.
6. **Given** a session in progress, **When** an admin marks a registration `attended` or `no_show`, **Then** the state is recorded.

---

### User Story 7 - Correct a Mistake, Visibly (Priority: P7)

An admin realises last week's score was entered wrong. They correct it. Every rating affected by
that match and everything after it is recomputed, and the correction is visible to the players it
touched.

**Why this priority**: Last in build order because it depends on a working rating engine and audit
substrate, but non-negotiable before the app is trusted — the admins also compete, and their power
over the standings has to be visible rather than merely well-intentioned.

**Independent Test**: Record three sessions of results, correct a score in the first, and verify
that every subsequent rating is recomputed from that point forward and that affected players can
see the correction.

**Acceptance Scenarios**:

1. **Given** a result recorded three sessions ago, **When** an admin corrects it, **Then** all ratings from that match forward are recomputed rather than the current totals being adjusted in place.
2. **Given** a correction has been applied, **When** the season is replayed from scratch, **Then** the replayed ratings match the recomputed ratings exactly.
3. **Given** any admin change to a result, rating, registration, or season setting, **When** the change is saved, **Then** actor, timestamp, and before and after values are recorded.
4. **Given** a player whose rating changed because of an admin correction, **When** they open the app, **Then** the correction and its effect on them is visible.
5. **Given** an admin deletes a session, a registration, or a result, **When** the deletion completes, **Then** the record is soft-deleted and remains traceable rather than disappearing.

---

### User Story 8 - Players Enter Their Own Scores (Priority: P8)

The game finishes. One of the four players on the court opens their phone and types the score in
there and then, instead of walking it over to the organiser. The rating updates immediately, exactly
as if an admin had entered it.

**Why this priority**: Lowest, deliberately. Result entry is the largest slice of admin work on the
night, so this is the highest-value item for the organiser — but the admin entry path in P4 has to
exist regardless, as the fallback for a flat phone or a player who cannot be bothered. That makes
this a pure addition on top of working machinery, and the safest thing to drop if the feature runs
long.

**Independent Test**: With a match assigned to four players, sign in as one of them, enter the score,
and verify the result is recorded with that player as the recorder and four RatingEvents are written.
Then sign in as a fifth player not in the match and verify they cannot enter or amend it.

**Acceptance Scenarios**:

1. **Given** a player assigned to a match, **When** they enter the final score for that match, **Then** the result is recorded, attributed to them, and rated exactly as an admin-entered result would be.
2. **Given** a player not assigned to a match, **When** they attempt to enter or amend its score by any means including a directly crafted request, **Then** the attempt is refused server-side.
3. **Given** a result entered by one player, **When** another of the four players on that court amends it while the session is open, **Then** the amendment is accepted, attributed, audited, and the affected ratings are recomputed.
4. **Given** a closed session, **When** a player attempts to amend a result, **Then** the attempt is refused and only an admin can change it.
5. **Given** a player entering a score, **When** they attempt to mark the match a walkover, retirement, or abandonment, **Then** the option is not available to them — those remain admin judgements.
6. **Given** the last outstanding match in a session, **When** a player enters its score, **Then** the session closes automatically just as it would have on an admin's entry.
7. **Given** any result, **When** anyone views it, **Then** who entered it and when is visible.

---

### Edge Cases

- A brand-new player joins two seasons before being confirmed in either — one task per player per season, not one task overall, since ratings are season-scoped.
- A player is confirmed, plays no matches, and joins the next season — the confirmed value carries forward like any other rating.
- Two unconfirmed players are on the same court — the match rates with both at 50.0, and confirming either one later recomputes it.
- An admin confirms a rating identical to the 50.0 placeholder — the recompute runs and produces no change, which is correct and must not error.
- An unconfirmed player is never confirmed and the season ends — their placeholder-derived rating stands and carries forward, with the task still open as a visible loose end.
- An admin overrides a rating mid-session, between rounds — later rounds compute from the new value; already-recorded matches are untouched. This is the difference between an override, which is forward-only, and a confirmation, which is retroactive.
- An admin overrides a rating to a value outside the 0–100 scale — refused.
- A player registers, is waitlisted, and the session's capacity is then raised by the admin — the waitlist promotes into the new spaces in order.
- Capacity is lowered below the current registered count — already-registered players are not silently demoted; the admin is told the session is over capacity and decides.
- A player withdraws after registration has closed — the spot is not auto-promoted, because there is no longer a self-serve path to fill it; the admin resolves it at the venue.
- An odd number of attendees for the court count leaves players on a bye. In this feature the admin decides who sits; balancing byes is feature 002's problem.
- Fewer than four attendees are present — no match can be formed and the round cannot be created.
- A player is added to a session mid-way through and joins from round 3 — their earlier absence produces no RatingEvents and does not count as byes.
- A match is entered with a tied score — refused, because a match must have a winner. Abandonment is the route for a game that did not resolve.
- A score is entered above the season's configured points-to-win — accepted, because deuce means a game to 21 can finish 24–22, but any score above 30 prompts a confirmation before it is saved.
- A rating computation would push a player below 0 or above 100 — the result is clamped to the scale and the clamping is recorded on the RatingEvent, so replay stays exact.
- Two admins edit the same result concurrently — the second write is rejected rather than silently overwriting, and the admin is shown the current value.
- A season ends while a session inside it is still open — the session completes and its results still write to that season.
- An admin force-finishes a session in which no result has been entered at all — permitted, warned about, and the session closes with no points winner and no RatingEvents.
- A session is force-finished, then reopened, and the missing results are entered late — those matches rate normally when entered, and the session closes again.
- A match left unresolved by a force-finish is later given a result after reopening — the ratings apply from that point; no attempt is made to reconstruct what the standings would have looked like on the night.
- The schedule board is opened for a session that has no rounds yet — it shows the attendee list and states that no round has been assigned.
- The schedule board is opened by a player who is on a bye that round — they see the courts and their own bye status, not an empty screen.
- Two players on the same court enter conflicting scores seconds apart — the second write is refused under the existing concurrency rule and the submitter is shown the current value, rather than one silently overwriting the other.
- A player enters a score, then an admin corrects it — the admin's value stands and both entries are in the audit trail with their respective actors.
- A player enters the score for a match they played, then withdraws from the session — the result stands; withdrawal does not retract a played match.

## Requirements *(mandatory)*

### Functional Requirements

#### Accounts, Access, and Personas

- **FR-001**: System MUST require an authenticated identity before returning any league data. No unauthenticated or public view of any kind exists.
- **FR-002**: System MUST support exactly two roles, Player and Admin, and every Admin MUST also be a Player who can be assigned to matches.
- **FR-003**: The Admin role MUST only be grantable by an existing Admin. There MUST be no self-service path to escalate.
- **FR-004**: System MUST evaluate every authorisation decision server-side per request. Any role, user identifier, permission, or claimed persona arriving from the client MUST be treated as untrusted.
- **FR-005**: A player's email and phone MUST be visible only to that player and to Admins, and MUST be absent from data returned to other players, not merely hidden in the interface.
- **FR-006**: System MUST provide account creation, sign-in, and account recovery through a managed identity provider, and MUST NOT implement its own password storage, session token minting, or password reset flow.
- **FR-007**: A player profile MUST hold display name and email as required fields and phone as optional. No address, date of birth, or photo is collected.
- **FR-008**: Display names MUST be unique across the league, compared case-insensitively, so that a standings row, a court assignment, and a result identify exactly one person without further qualification.
- **FR-009**: An Admin MUST be able to switch between Admin view and Player view from a single account without re-authenticating.
- **FR-010**: The currently active persona MUST be unambiguous on screen at all times.
- **FR-011**: Player view for an Admin MUST present the player experience with no admin-only affordance visible, so it is a faithful representation of what an ordinary player sees.
- **FR-012**: The persona switch MUST be a view preference only and MUST NOT alter what the account is permitted to do. Being in Player view MUST NOT revoke any admin right.
- **FR-013**: An account without the Admin role MUST have no persona switch, and MUST gain no capability by claiming one.

#### Season

- **FR-014**: An Admin MUST be able to create a season with a name, a start date, and an end date.
- **FR-015**: A season MUST carry these rating settings, defaulting to the values recommended in the algorithm file: scale factor `SF` (2.0), K-factor `K` (0.5), margin cap `δ_max` (5), volatility multiplier `V_M` (2.0), provisional match threshold (5), and the points a game is played to (21). There MUST be no starting-rating setting.
- **FR-016**: A season's rating settings MUST be editable until that season's first Result is recorded, and MUST be refused thereafter.
- **FR-017**: Every session MUST belong to exactly one season, and every rating and standing MUST be scoped to one season.

#### Session

- **FR-018**: An Admin MUST be able to create a session under a season with date, start time, venue, court count, player capacity, registration open time, and registration close time.
- **FR-019**: All times MUST be stored in UTC and displayed in `Australia/Sydney`.
- **FR-020**: A session MUST carry a lifecycle state of `scheduled`, `in_progress`, or `closed`.
- **FR-021**: A session MUST close automatically once every match it contains has a recorded result, including matches marked walkover, retirement, or abandonment.
- **FR-022**: An Admin MUST be able to force-finish a session that still has matches without results. Before it completes, the system MUST warn the admin and name every match still missing a score.
- **FR-023**: Force-finishing MUST settle the session on the results already entered. It MUST NOT invent, estimate, or zero any missing result, and matches left without a result MUST produce no RatingEvent.
- **FR-024**: Closing a session — automatically or by force — MUST finalise its session points winner and its attendance record, and MUST prevent new rounds being added.
- **FR-025**: An Admin MUST be able to reopen a closed session, and reopening MUST be audited like any other admin action.
- **FR-026**: Ratings MUST be computed as each match result is entered, not batched to session close. Closing a session MUST NOT itself change any rating.

#### Attendance, Registration, and Waitlist

- **FR-027**: A player MUST be able to register for a session while its registration window is open.
- **FR-028**: A registration MUST enter state `registered` when the session is below capacity and `waitlisted` when it is at or above capacity.
- **FR-029**: The waitlist MUST be ordered by registration time, and the longest-waiting waitlisted player MUST be promoted automatically when a registered player withdraws while registration is open.
- **FR-030**: A player MUST be able to withdraw from a session, setting their registration to `withdrawn`.
- **FR-031**: An Admin MUST be able to add or remove an attendee at any time, including after registration closes and during the session.
- **FR-032**: An Admin MUST be able to mark a registration `attended` or `no_show`.

#### Rating Lifecycle: Carry-Forward, Seeding, and Override

- **FR-033**: System MUST NOT assign any player an automatic starting rating.
- **FR-034**: When a player joins a season and holds a rating from any previous season, that rating MUST become their starting rating in the new season, with no admin involvement.
- **FR-035**: When a player joins a season and holds no rating in any season, they MUST be recorded as unconfirmed in that season and the system MUST create an admin task naming that player and that season.
- **FR-036**: An unconfirmed player MUST be able to register for sessions, appear on attendance lists, and otherwise use the application normally.
- **FR-037**: An unconfirmed player MUST be assignable to a match and their results recordable without waiting for an admin. For any match played before confirmation, the engine MUST rate the match using the scale midpoint, 50.0, as that player's rating.
- **FR-038**: An unconfirmed player MUST appear in that season's standings flagged as unconfirmed, so the placeholder is not read as a settled rating.
- **FR-039**: Admin view MUST present a queue of pending admin tasks. In this feature the only task type is confirming a player's starting rating, and the task MUST remain open until confirmed.
- **FR-040**: An Admin MUST be able to close a task by entering a single rating value on the 0–100 scale, which MUST replace the 50.0 placeholder as that player's starting rating.
- **FR-041**: Confirming a starting rating MUST write a RatingEvent carrying the acting admin and a reason identifying it as a seeding, not a silent write of a stored value.
- **FR-042**: An Admin MUST be able to enter ratings for several pending seed tasks on one screen and save them in a single pass, so that a launch batch of forty players does not require forty separate interactions.
- **FR-043**: Each confirmation within a batch MUST behave exactly as an individual confirmation does — its own RatingEvent, its own audit entry, and its own retroactive recompute where that player has already played.
- **FR-044**: Saving a batch in which only some ratings were filled in MUST apply the filled ones and leave the remainder as open tasks.
- **FR-045**: An Admin MUST be able to set any player's rating directly at any time, without a match.
- **FR-046**: An override MUST write a RatingEvent carrying the acting admin and a reason identifying it as an override.
- **FR-047**: An override MUST be visible to the affected player.
- **FR-048**: Subsequent match results MUST compute from the overridden value, and replaying the season MUST reproduce it, because the override is part of the event history rather than a correction applied outside it.
- **FR-049**: A rating value set by seeding or override MUST be within the 0–100 scale, and values outside it MUST be refused.

#### Rounds and Manual Pairing

- **FR-050**: An Admin MUST be able to create a round within a session. All courts within a round are understood to play simultaneously.
- **FR-051**: For each court in a round, an Admin MUST be able to record a match by assigning exactly four attendees as two sides of exactly two players each.
- **FR-052**: System MUST refuse any round assignment that places the same player in more than one match in that round.
- **FR-053**: System MUST refuse assigning any person who is not an attendee of that session.
- **FR-054**: Attendees not assigned to a court in a round MUST be recorded as being on a bye for that round.
- **FR-055**: A Side MUST exist for exactly one match and MUST NOT hold a rating, a record, or any identity that persists beyond that match.
- **FR-056**: System MUST NOT generate pairings in this feature. Every pairing is entered by an Admin.

#### Result Entry

- **FR-057**: An Admin MUST be able to record the final points scored by each side of a match.
- **FR-058**: System MUST refuse a result in which both sides have equal points.
- **FR-059**: A match MUST be markable as a walkover, a retirement, or an abandonment instead of carrying a score.
- **FR-060**: Every Result MUST record who recorded it and when.
- **FR-061**: Recording a result for one match MUST take no more than three taps.
- **FR-062**: Any of the four players assigned to a match MUST be able to record that match's result themselves, without an admin.
- **FR-063**: System MUST verify server-side that a player recording or amending a result is one of the four players assigned to that match. Anyone else MUST be refused.
- **FR-064**: A player-entered result MUST be rated by the identical path as an admin-entered one, producing the same RatingEvents and the same session-close behaviour.
- **FR-065**: A player MUST be able to amend a result for a match they played while the session is open. Once the session is closed, only an Admin may change it.
- **FR-066**: Marking a match a walkover, retirement, or abandonment MUST remain an admin-only action.
- **FR-067**: Every result MUST display who entered it and when, whether that was a player or an admin.
- **FR-068**: A player amending a result MUST trigger the same recompute and audit trail as an admin correction.

#### Rating Engine

- **FR-069**: The rating engine MUST implement the algorithm defined in `badminton_rating_algorithm.md` and nothing else. This specification MUST NOT restate the formula, and where this specification and that file disagree, that file governs.
- **FR-070**: Every player MUST hold at most one rating per season.
- **FR-071**: Completing a match MUST write exactly one RatingEvent per participating player — four per doubles match.
- **FR-072**: A RatingEvent MUST record the match where applicable, the rating before, the rating after, the delta, a reason, the acting admin where applicable, and a timestamp, and MUST be immutable once written.
- **FR-073**: A player's current rating MUST be the value carried by their most recent RatingEvent, never a separately maintained running total.
- **FR-074**: The rating calculation MUST be a function only of the four players' current ratings, the match result, and the season's rating settings. It MUST NOT read a clock, perform I/O, or consult randomness.
- **FR-075**: Replaying every recorded result, seeding, and override of a season in chronological order MUST reproduce every player's current rating exactly. These recorded inputs, not the computed RatingEvents, are what a replay reads.
- **FR-076**: A side's strength MUST be the arithmetic mean of the current ratings of its two members.
- **FR-077**: The rating change MUST be driven by the difference between the actual point differential and the point differential expected from the two sides' ratings, computed from the differential rather than from either side's absolute score.
- **FR-078**: A match MUST be zero-sum before per-player volatility is applied: the base delta gained by one side MUST equal the base delta lost by the other, so the two sides never disagree about what happened.
- **FR-079**: The same winning result MUST produce a larger rating gain when achieved against a higher-rated side than against a lower-rated side.
- **FR-080**: A side that loses by a margin substantially narrower than their rating gap predicts MUST gain rating despite the loss.
- **FR-081**: The base rating delta MUST be computed once per side and applied to both of its members, then scaled for each player individually by that player's own volatility multiplier. Two partners therefore receive the same base delta but not necessarily the same applied delta.
- **FR-082**: A player with fewer completed matches in the season than the provisional match threshold MUST have the volatility multiplier applied, causing their rating to move further than an established player's for the same result.
- **FR-083**: Provisional status MUST be shown wherever that player's rating is displayed.
- **FR-084**: Walkovers, retirements, and abandoned matches MUST record attendance, MUST NOT write a RatingEvent, and MUST NOT advance any player's provisional match count.
- **FR-085**: Ratings MUST NOT decay for absence. A player who misses sessions MUST return with the rating they left with. This is the player-facing consequence of FR-087 rather than a separate rule; FR-087 is the testable form.
- **FR-086**: A computed rating that would fall outside the 0–100 scale MUST be clamped to the scale, and the clamping MUST be recorded on the RatingEvent so that replay remains exact.
- **FR-087**: System MUST NOT apply time decay, recency weighting, or any other rule under which a rating changes without a new event. A rating recomputed after any amount of elapsed time, with no new events, MUST be identical. Timestamps are recorded for audit, ordering, and replay only.
- **FR-088**: The performance delta MUST be clamped to the season's margin cap before it affects any rating, so that overperformance beyond the cap produces no additional rating change. Between two evenly matched sides this means every result from 21–16 through 21–0 moves the rating identically.

#### Player Dashboard

- **FR-089**: A player MUST be able to see their current rating, the direction and size of its recent movement, their win/loss record, their upcoming matches, and their recent results for the active season.
- **FR-090**: The player's matches for the current session MUST render from cache when the network is unavailable.
- **FR-091**: An unconfirmed player MUST be shown that their rating is a placeholder awaiting admin confirmation, rather than being presented as a settled rating.

#### Standings

- **FR-092**: All logged-in users MUST be able to see the season standings, ordered by rating descending, with provisional players flagged.
- **FR-093**: The standings MUST show, per player, their rating, their win/loss record, and their matches played — not rating alone.
- **FR-094**: For each session, the system MUST show the session points winner — cumulative points won on the night — presented separately from the season standings so the two are not conflated.
- **FR-095**: Rating trend and win/loss outcome MUST NOT be conveyed by colour alone.

#### Schedule Board

- **FR-096**: All logged-in users MUST be able to see a schedule board for a session showing, for the current round, every court and the four players assigned to it, plus who is on a bye.
- **FR-097**: The schedule board MUST show every player's placement, not only the viewer's own — it is the shared "who is on which court" answer for people standing in the hall.
- **FR-098**: The schedule board MUST reflect the current state of the session when loaded or refreshed. It MUST NOT poll the server on a timer and MUST NOT hold an open connection.
- **FR-099**: The schedule board MUST read the current round from the server on each load, holding no client-side assumption about which round is current, so that automatic updating can be added later without redesigning the view.

#### Corrections and Audit

- **FR-100**: An Admin MUST be able to correct a previously recorded result.
- **FR-101**: Correcting a result MUST trigger a recompute of all affected ratings from that match forward, and MUST NOT patch a running total in place. Confirming an unconfirmed player's starting rating MUST use the same machinery, recomputing every match that player appeared in from their first match forward, so that a placeholder which turned out to be wrong does not remain baked into their opponents' ratings.
- **FR-102**: Every admin action that changes a result, a rating, a registration, or a season setting MUST record the actor, the timestamp, and the before and after values. This includes seeding and override.
- **FR-103**: An audit record MUST be visible to the players it affects.
- **FR-104**: Deleting a session, a registration, or a result MUST be a soft delete. Nothing a player can see disappears without a trace.
- **FR-105**: Concurrent edits to the same result MUST NOT silently overwrite one another; the losing write MUST be refused and the current value shown.

#### Presentation

- **FR-106**: Every screen MUST be usable one-handed at 375px wide, with desktop presented as a scaled-up phone layout rather than a separate design.
- **FR-107**: Text contrast and touch target sizes MUST meet WCAG 2.1 AA.

### Key Entities

- **Player**: A person with an account. Holds display name, email, optional phone, and role. Contact details are owner-and-admin visible only. An Admin is a Player with extra powers and two view personas, not a separate account type.
- **Season**: A bounded run of sessions with one set of rating settings and one leaderboard. Rating settings freeze at the first recorded result.
- **SeasonRating**: A player's rating within one season. At most one per player per season. Until carried forward or confirmed by an admin the player is unconfirmed: they play normally and the engine substitutes the 50.0 midpoint, which confirmation later replaces retroactively.
- **Session**: One evening of badminton at a venue, belonging to a season. Carries date, time, venue, court count, capacity, a registration window, and a lifecycle state of `scheduled`, `in_progress`, or `closed`. Closes automatically when every match has a result, or early by admin force-finish.
- **Registration**: A player's relationship to a session. States: `registered`, `waitlisted`, `withdrawn`, `attended`, `no_show`.
- **Round**: A time slice within a session in which all courts play simultaneously. Attendees are either in a match or on a bye.
- **Match**: One game on one court in one round, between two sides.
- **Side**: Exactly two players, existing for one match only. Never a rated entity and never carries a record.
- **Result**: The final score of a match plus who recorded it and when, or a marker that the match was a walkover, retirement, or abandonment.
- **LedgerEntry**: An immutable, ordered record of something that *causes* a rating to change — a match result, a seeding, or an admin override. The ledger is the input history a replay reads (FR-075), and is never modified: a correction appends an entry superseding an earlier one.
- **RatingEvent**: An immutable record of one player's rating *having* changed — match where applicable, before, after, delta, reason, acting admin where applicable, timestamp. RatingEvents are computed from the ledger, and are what a player reads to see their current rating and its history.

> **Unconfirmed and provisional are different things, and one player can be both.**
> *Unconfirmed* means no admin has set their starting rating yet, so the engine is using the 50.0
> placeholder — it is about where the number came from. *Provisional* means fewer than five completed
> matches, so the volatility multiplier applies — it is about how fast the number is still moving. A
> newcomer is both on day one; after five matches at a confirmed rating they are neither. FR-038 and
> FR-083 each require their own indicator, and the interface must not merge them into one badge.
- **AdminTask**: A unit of pending admin work surfaced as a queue in Admin view. In this feature the only type is "seed this player's rating", naming a player and a season. Created by the system, closed by an admin.
- **AuditEntry**: An immutable record of an admin action that changed a result, rating, registration, or season setting — actor, timestamp, before, after.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A full session runs from registration through the final round without any participant using an outside chat group to answer a logistics question.
- **SC-002**: Admin effort to run a session, excluding result entry, is under 5 minutes.
- **SC-003**: Entering the results for a 6-court round takes under 2 minutes, at no more than three taps per match.
- **SC-004**: Replaying every event of a completed season from scratch reproduces 100% of current player ratings with zero discrepancies, including seasons containing seedings, overrides, and corrections.
- **SC-005**: A corrected historical result propagates to every affected rating, and the correction is visible to every affected player, without any manual rating adjustment.
- **SC-006**: No player is ever kept off a court waiting for an admin. A newcomer plays the night they arrive, and confirming their real rating afterwards leaves every rating their matches touched correct.
- **SC-007**: An admin can move between running the session and viewing their own player experience in a single action, with no re-authentication.
- **SC-008**: Every screen is operable one-handed on a 375px-wide phone, verified across the registration, round entry, dashboard, and standings flows.
- **SC-009**: With the network disabled, a player can still see their matches for the current session.
- **SC-010**: With 25 concurrent users active on a session night, result entry and dashboard loads both complete within 2 seconds at the 95th percentile, measured from a phone on venue wifi.
- **SC-011**: A player opening the app can find their current rating and their next session within 10 seconds without assistance.
- **SC-012**: 100% of admin changes to results, ratings, registrations, and season settings are attributable to a named actor with before and after values.
- **SC-013**: Steady-state monthly hosting cost remains under the constitutional ceiling of 20 AUD.
- **SC-014**: On a session where players enter their own scores, the admin records no results at all and the session still closes correctly.

## Assumptions

Recorded where the source documents did not specify a detail and a reasonable default was chosen.
Each of these is cheap to revisit in `/speckit-clarify`.

- **The algorithm file is authoritative and complete for the maths.** Where the product brief's older
  prose and the algorithm file conflict, the algorithm file wins. This spec therefore drops the
  win/loss-versus-margin blend weight, which the chosen algorithm does not have. The margin cap was
  removed with the old formula and reinstated on 2026-08-18 in a different form — it now clamps the
  performance delta rather than a raw score margin (FR-088).
- **The 0–100 rating scale from the algorithm replaces the brief's earlier four-digit examples.**
- **A player "joining a season" is what triggers carry-forward or a seed task.** The user described
  this as joining a league or tournament; this spec maps it to the existing Season concept rather
  than introducing a fourth container, since the brief deliberately fixes the domain vocabulary.
- **Seed tasks are per player per season**, because ratings are season-scoped.
- **An unconfirmed player plays at the 50.0 midpoint rather than being blocked.** Decided 2026-08-17,
  reversing an earlier draft. The midpoint is the least-wrong guess available — it assumes nothing,
  and the volatility multiplier moves the newcomer off it quickly.
- **Confirmation is retroactive; override is forward-only.** The source material did not distinguish
  these, but they are different acts. Confirming replaces a placeholder that should never have stood,
  so it recomputes history under constitution Principle I's correction rule. Overriding is a
  deliberate present-tense decision about a real rating, so it takes effect going forward. If you
  want confirmation to be forward-only too, that is a one-line change — but it leaves a wrong
  placeholder permanently embedded in the ratings of everyone the newcomer played.
- **Authentication is delegated entirely.** The brief says "sign up, log in, password reset", but
  constitution Principle III forbids hand-rolled auth. Those capabilities exist for the user,
  provided by a managed identity provider, with no auth code of our own.
- **One active season at a time.** Nothing requires concurrent seasons, and allowing them multiplies
  the standings and rating-scope questions.
- **Provisional players appear on the leaderboard**, badged, per brief §6.2.
- **Session points winner is raw cumulative points**, per brief §6.3, with no per-game normalisation
  even though byes mean attendees may play unequal numbers of games.
- **Admins may add walk-up attendees**, and seed them on the spot.
- **Any admin can act on any session and any task.** No notion of an owning admin, since there are
  one to three of them and every action is audited.
- **A match must have a winner.** Ties are refused; an unresolved game is recorded as an abandonment.
- **Ratings are clamped to 0–100.** The algorithm defines the scale but not the out-of-range
  behaviour; clamping with the clamp recorded is the option that preserves exact replay.
- **Lowering capacity below current registrations does not evict anyone.** The admin is warned and
  decides.
- **Rating trend is measured against the player's rating at the start of the current season's most
  recent completed session.**
- **Scale targets follow brief §8**: around 40 registered players, 25 concurrent on a session night,
  6 courts, 8 rounds.
- **Availability is best effort.** An hour of downtime midweek is acceptable.

## Dependencies

- `badminton_rating_algorithm.md` is the normative rating formula. As of 2026-08-18 it carries no
  open questions: time decay is removed and the margin cap is set.
- A managed identity provider is available and is the sole source of authentication (constitution
  Principle III).
- Feature 002, the Americano rotation engine, depends on this feature's rating engine being
  validated against real session data. Nothing in this feature may depend on 002.

## Out of Scope

Explicitly excluded from this feature, to be revisited in the numbered features noted:

- Automated round generation and the §6.1 rotation invariants — feature 002.
- Notifications of any kind, including registration opening, waitlist promotion, and new admin tasks
  — feature 003. In this feature the admin discovers pending tasks by opening the portal.
- Admin task types beyond rating seeding.
- **Any automatic updating of the schedule board.** Decided on 2026-08-18 after weighing the options:
  the board renders on load and refresh, and the player refreshes. Push was rejected because holding
  25 open connections for two hours is exactly the always-on compute Principle II forbids. Polling was
  rejected for now because it fights the bad-venue-wifi and offline-cache requirements to solve a
  problem nobody has measured. Revisit if players are observed walking to the wrong court; polling is
  then a small addition, which FR-100 keeps cheap.
- **Trophies and achievement badges.** An emoji-denoted awards section keyed to criteria — most wins,
  biggest upset, longest streak, and similar. Explicitly deferred on 2026-08-18 until the MVP is
  running, because the criteria are worth choosing against real data rather than guessed at now.
- Head-to-head records, partner chemistry, and rating trend charts — feature 004.
- Cost splitting — feature 005, deferred out of v1.
- **The opponent-confirmation protocol for player-submitted results.** Players entering their own
  scores is now in scope (User Story 8), but without any confirmation step: entries are trusted,
  attributed, and correctable. Requiring the opposing side to agree, and handling disputes when they
  do not, is deferred.
- Singles. A side is always exactly two players.
- Payment processing, public unauthenticated pages, native mobile apps, multi-tenancy, live scoring,
  and venue court booking.
