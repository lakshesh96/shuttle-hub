# Specification Quality Checklist: League Core Slice

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-08-17
**Last Updated**: 2026-08-17
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`

### Revision history

**2026-08-17, second pass** — `badminton_rating_algorithm.md` adopted as the normative formula, plus
four new product surfaces: persona switch, rating carry-forward, admin seeding queue, admin override.
Spec grew from 61 to 83 functional requirements and from 6 to 7 user stories. Two markers closed,
two opened.

### Closed since the first pass

- **Partner rating delta** — resolved by the algorithm. The base delta is computed once per side and
  applied to both members, then scaled per player by that player's own volatility multiplier. Same
  base, different applied value. Now FR-062.
- **Cross-season rating initialisation** — resolved by decision: carry forward where a prior rating
  exists, otherwise an admin seeds it from a task queue. Now FR-025 to FR-033.

### Third pass, 2026-08-17

Time decay removed from the algorithm; unconfirmed players now play at the 50.0 midpoint rather than
being blocked. Constitution amended to v1.3.0. FR count unchanged at 83; US3 gained a scenario.

Closed this pass:

- **Half-life decay** — resolved by decision. Time decay is removed from the algorithm file and
  forbidden by constitution Principle I. FR-068 is now a positive requirement: a rating recomputed
  with no new events is identical however much time has passed.
- **Unconfirmed players blocked from matches** — reversed by decision. FR-029 now requires they be
  assignable and rated at the 50.0 placeholder; FR-077 makes confirmation retroactive.

### Fifth pass, 2026-08-18 — `/speckit-clarify`

Three questions asked and answered, plus five volunteered requirements folded in. Spec grew from 84
to 106 functional requirements, 7 to 8 user stories, 13 to 14 success criteria. All requirement and
scenario numbering re-sequenced; no markers introduced.

Resolved:

- **Session lifecycle** — sessions close automatically when every match has a result, or early by
  admin force-finish with a warning naming the missing scores. New `scheduled`/`in_progress`/`closed`
  state on Session.
- **Rating timing** — computed per match as results land, never batched to close. This was the
  reading that preserves feature 002, which needs live ratings mid-session to generate the next round.
- **Schedule board** — new shared view of every court and every player. Live push updating explicitly
  deferred pending a runtime design discussion, and listed in Out of Scope so it does not block.
- **Leaderboard stats** — rating, win/loss record, and matches played per row.
- **Player score entry** — promoted into scope as User Story 8 at lowest priority, without opponent
  confirmation. Only the confirmation-and-dispute protocol remains deferred.
- **Launch seeding** — the task queue accepts several ratings on one screen in a single save.
- **Display name uniqueness** — unique league-wide, case-insensitive.
- **Trophies** — explicitly deferred post-MVP, recorded in both Out of Scope and the brief's Next list.

Contradiction repaired: an Assumption still claimed the spec "drops the margin cap", which stopped
being true when the cap was reinstated on 2026-08-18.

### Fourth pass, 2026-08-18 — all markers closed

- **Margin farming** — resolved. The performance delta is clamped to a per-season margin cap,
  defaulting to ±5 (FR-070). Between evenly matched sides every result from 21–16 to 21–0 now rates
  identically. Constitution Principle VI regains a margin-cap assertion in its corrected form.
- **Performance delta defect** — fixed as part of the same change. `δ = A_A − E_A` against a clamped
  expected score made the two teams disagree about the same match: a favourite winning 21–15 scored
  `δ = 0` while the loser's side scored `δ = −3`, so the update was not zero-sum. The algorithm now
  computes `δ = (A_A − A_B) − D_E` from the differential. FR-060 is the regression test.

FR count 83 → 84. Spec carries zero [NEEDS CLARIFICATION] markers and nothing blocks `/speckit-plan`.

### Remaining open question elsewhere — not this feature

`product-brief.md` §6.1 still carries the precomputed-versus-live round generation decision. That
belongs to feature 002 and is deliberately absent from this spec.

### Notes on items that passed with qualification

- **"No implementation details"** — the spec names a *managed identity provider* as a category
  (FR-006) without naming a vendor, and cites the algorithm file as normative without restating its
  maths (FR-051). Both are constraints handed down by governance, not technology selections made
  here, so they are treated as in-bounds for a spec.
- **"Testable and unambiguous"** — FR-056 states the rating function performs no I/O, reads no clock,
  and consults no randomness. Engineering-flavoured language, but it restates constitution
  Principle I verbatim and is directly testable, so it is retained. Note it is also the requirement
  FR-068 is in tension with.
