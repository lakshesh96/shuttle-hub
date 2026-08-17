<!--
Sync Impact Report
==================
Version change: (unfilled template) → 1.1.1
Source: authored content adopted from starter-constitution.md (v1.1.0), conformed to the
resolved `constitution-template` scaffold and installed at the canonical path.

Bump rationale: PATCH. No principle was added, removed, or redefined. The only substantive
edit corrects Spec Kit command references from dot form (`/speckit.plan`) to the hyphen form
actually registered in this repository (`/speckit-plan`), so the workflow gates name commands
that exist. Prior 1.0.0 → 1.1.0 amendment history is preserved in the Governance footnote.

Modified principles: none renamed, none redefined.
  I.   Ratings Are Deterministic and Replayable   (unchanged)
  II.  Scale-to-Zero and Cost-Capped              (unchanged)
  III. Managed Identity, Zero Hand-Rolled Auth    (unchanged)
  IV.  Mobile-First, Court-Ready                  (unchanged)
  V.   Admin Actions Are Audited and Reversible   (unchanged)
  VI.  Test-First Where the Logic Actually Lives  (unchanged)
  VII. Boring, Small, and Singular                (unchanged)

Added sections: none beyond the scaffold's own structure. Template slots mapped as:
  [SECTION_2_NAME] → Additional Constraints
  [SECTION_3_NAME] → Development Workflow
Template carries five principle slots; this project defines seven, per the scaffold's
allowance for a project-specific principle count.

Removed sections: none.

Deferred TODOs: none. All placeholder tokens resolved.

---

Amendment 1.2.0 (2026-08-17)
Version change: 1.1.1 → 1.2.0
Bump rationale: MINOR. Materially expanded guidance across four principles following adoption of
`badminton_rating_algorithm.md` as the normative rating formula. Nothing removed or redefined.

Modified principles (all keep their names):
  I.   Ratings Are Deterministic and Replayable  — added the normative reference to the algorithm
       file; added the rule that seeding and override write RatingEvents; added an explicit stance
       on the algorithm's §3 half-life decay, which conflicts with the standing clock prohibition.
  III. Managed Identity, Zero Hand-Rolled Auth   — added the persona-switch rule: a view preference,
       never a permission.
  V.   Admin Actions Are Audited and Reversible  — named rating seeding and override explicitly.
  VI.  Test-First Where the Logic Actually Lives — rewrote the rating engine's required test list.
       REMOVED the assertion "margin beyond the configured cap changes nothing", which the chosen
       algorithm makes untestable: it has no margin cap. ADDED assertions for
       performance-versus-expectation, provisional volatility, unrated players being unassignable,
       and seeding/override provenance.

Added sections: none. Removed sections: none.

Follow-up TODOs — two open questions block `/speckit-plan` (product-brief.md §6.7):
  TODO(HALF_LIFE_DECAY): keep the incremental engine and drop the algorithm's time decay, or adopt
    weighted-history recompute and amend Principle I to admit an as-of date input.
  TODO(MARGIN_FARMING): accept uncapped margin influence, or cap the performance delta. The old
    cap-based mitigation is gone with the old formula.

---

Amendment 1.3.0 (2026-08-17)
Version change: 1.2.0 → 1.3.0
Bump rationale: MINOR. A new mandatory test assertion was added and an existing one replaced, and
Principle I's conditional stance on time-decay became an absolute rule. Nothing removed or redefined.

Modified principles (all keep their names):
  I.   Ratings Are Deterministic and Replayable  — the half-life question is CLOSED. The conditional
       "until settled, MUST NOT introduce decay, and amend this principle first if adopted" clause
       is replaced by an absolute prohibition on time-decay and recency weighting, matching the
       algorithm file's removal of the half-life weighting. Added the placeholder-rating rule:
       computing against an unconfirmed player's midpoint is permitted, and confirmation recomputes.
  VI.  Test-First Where the Logic Actually Lives — REPLACED the assertion "an unrated player cannot
       be assigned to a match", now contradicted by the midpoint-default decision, with one asserting
       midpoint rating plus retroactive recompute on confirmation. ADDED an assertion that a rating
       recomputed with no new events is bit-identical however much time has passed, which is the
       regression test for time-decay never returning.

Added sections: none. Removed sections: none.

Resolved since 1.2.0:
  TODO(HALF_LIFE_DECAY) — CLOSED. Time decay is removed from the algorithm and forbidden here.

Follow-up TODOs — one open question blocks `/speckit-plan` (product-brief.md §6.7):
  TODO(MARGIN_FARMING): accept uncapped margin influence, or cap the performance delta.

---

Amendment 1.4.0 (2026-08-18)
Version change: 1.3.0 → 1.4.0
Bump rationale: MINOR. Two mandatory test assertions added to Principle VI following the margin-cap
decision and the zero-sum fix in the algorithm. Nothing removed or redefined.

Modified principles (name unchanged):
  VI.  Test-First Where the Logic Actually Lives — ADDED an assertion that overperformance beyond the
       season's margin cap changes nothing, restoring in its correct form the cap test that 1.2.0
       removed as untestable; the cap now exists again, applied to the performance delta rather than
       to a raw score margin. ADDED an assertion that a match is zero-sum before the volatility
       multiplier, which is the regression test for the non-symmetric performance-delta defect fixed
       in the algorithm file on 2026-08-17.

Added sections: none. Removed sections: none.

Resolved since 1.3.0:
  TODO(MARGIN_FARMING) — CLOSED. The performance delta is clamped to a per-season margin cap,
    defaulting to ±5.

Follow-up TODOs: none. No open question blocks `/speckit-plan` for feature 001.
-->


# SmashLeague Constitution

Non-negotiable principles for every spec, plan, task, and pull request in this repository.
`/speckit-plan` and `/speckit-analyze` check proposals against this document. A violation is
either fixed or explicitly justified in the plan's Complexity Tracking table — never silently
ignored.

## Core Principles

### I. Ratings Are Deterministic and Replayable

The rating formula is defined in **`badminton_rating_algorithm.md`** at the repository root. That
file is normative: the engine implements it and nothing else, and no spec, plan, or implementation
may restate, fork, or quietly extend the maths. Changing the formula means changing that file.

The rating engine is a pure function of `(current ratings, match result, season settings)`.
It performs no I/O, reads no clock, and consults no randomness. Every rating change is persisted
as an immutable `RatingEvent` recording match, before, after, delta, and reason. Rating changes
that do not arise from a match — an admin seeding a newcomer, an admin override — are `RatingEvent`s
too, distinguished by reason, never a silent edit of a stored number.

Rebuilding all ratings from the ordered event history MUST reproduce current ratings exactly.
A corrected historical result MUST trigger a recompute from that point forward, not an in-place
patch of a running total.

The clock prohibition is absolute and settled. The algorithm's half-life weighting of older matches
was removed on 2026-08-17 precisely because it made a rating a function of *when it is asked*. No
implementation may reintroduce time-decay, recency weighting, or any other rule under which a rating
changes without a new event. Timestamps are recorded for audit, ordering, and replay, and are never
an input to the maths.

A rating may be computed against a **placeholder** — a player whose starting rating an admin has not
yet confirmed is rated at the scale midpoint. A placeholder is provisional by construction: when the
real value is confirmed it replaces the placeholder and every match the player appeared in is
recomputed from their first match forward, under the same rule as a corrected result.

*Rationale:* this is a social league. The first time someone says "that's not what my rating was
last week" and there is no way to prove it, the app loses all authority. Replayability also makes
the engine trivially unit-testable and lets us change algorithm mid-project without data loss.

### II. Scale-to-Zero and Cost-Capped

This runs on a personal AWS account for a group of roughly 15 people. Idle cost MUST be effectively zero.

- No always-on compute, no NAT Gateway, no idle load balancer, no provisioned database instance unless the plan justifies it against a cheaper serverless alternative.
- An AWS Budget with an alarm at the ceiling below MUST exist before the first deploy.
- **Ceiling: 20 AUD/month.** Any design whose steady-state cost exceeds this is rejected.
- Region: `ap-southeast-2`.

*Rationale:* the project dies the month it costs more than the shuttlecocks.

### III. Managed Identity, Zero Hand-Rolled Auth

Authentication uses a managed identity provider. This repository MUST NOT contain password
hashing, session token minting, or password reset flows of its own.

Authorisation is enforced server-side on every request. A role, user id, or permission arriving
from the client is untrusted input. Client-side route guards are cosmetic only and are never the
sole control on an admin action.

The admin/player persona switch is a **view preference, not a permission**. The server decides what
an account may do from its stored role alone and MUST ignore the persona the client claims to be in.
An admin in Player view retains every admin right; a player who forges the switch gains none.

*Rationale:* auth is the one place where a hobby-project bug becomes a real-world incident, and
it is fully solved by managed services.

### IV. Mobile-First, Court-Ready

The primary device is a phone held by someone standing on a court with poor venue wifi.

- Every screen MUST be usable one-handed at 375px wide.
- The "my matches for tonight" view MUST render from cache when the network is unavailable.
- Result entry MUST take no more than three taps per match.
- Desktop is a scaled-up phone layout, not a separate design.

*Rationale:* if the organiser has to get their laptop out mid-session, everyone goes back to
WhatsApp.

### V. Admin Actions Are Audited and Reversible

Any admin action that changes a result, a rating, a registration, or a season setting MUST record
actor, timestamp, and before/after values, and MUST be visible to affected players. This explicitly
includes seeding a newcomer's first rating and overriding an existing one — the two places where an
admin sets a number that everyone else's rating is then computed against.

Destructive operations are soft deletes. Nothing that a player can see disappears without a trace.

*Rationale:* the admins also compete. Trust requires that their power over the standings is
visible, not merely well-intentioned.

### VI. Test-First Where the Logic Actually Lives

Two areas MUST have tests written before implementation:

1. **The rating engine** — golden-file tests over a full simulated season, plus tests asserting:
   beating a higher-rated side gains more than the same result against a lower-rated side; a
   narrow loss to a much stronger side can still gain rating, per the algorithm's
   performance-versus-expectation model; a provisional player's rating moves further than an
   established player's off the identical result; a walkover produces no `RatingEvent` and does not
   advance the provisional match count; overperformance beyond the season's margin cap changes
   nothing, so between evenly matched sides a 21–16 and a 21–0 rate identically; a match is zero-sum
   before the volatility multiplier, so the two sides never disagree about what happened; a rating
   recomputed with no new events is bit-identical however much time has passed; an unconfirmed player
   is rated at the midpoint and confirming their real rating recomputes every match they appeared in;
   a seeding and an admin override each write a `RatingEvent` carrying the acting admin; and
   replaying a season's events from scratch reproduces current ratings exactly.
2. **Round generation** — property tests asserting the invariants in §6.1 of the product brief:
   no player twice in one round; no consecutive bye while another player has had none; game counts
   within one across the session; no repeated partner before the pool is exhausted; opponent repeats
   minimised; side strengths within tolerance on every court.

These tests are generated from the invariants as stated in the spec, not reverse-engineered from
the implementation. If a test needs changing to make the code pass, the spec is what changes first.

Everywhere else, tests are encouraged but not gated. CRUD screens do not need a test pyramid.

*Rationale:* proportionality. The bugs that will hurt are algorithmic and silent, not a mislabelled
form field.

### VII. Boring, Small, and Singular

One deployable API. One datastore. One frontend. No microservices, no event bus, no queues, no
caching layer, no GraphQL federation, until a specific measured problem demands it.

Adding a new runtime dependency or AWS service requires a one-paragraph justification in
`plan.md` naming the problem it solves and the simpler option it beats.

*Rationale:* the complexity budget of a weekend project is spent almost immediately, and this app's
peak load is twenty-five people tapping scores into their phones.

## Additional Constraints

- **Infrastructure as code.** All AWS resources are defined in code and deployable from a clean
  account with a single command. No console-only changes. A resource created by hand is a bug.
- **Secrets** never enter the repository, the frontend bundle, or logs.
- **Data minimisation.** Store display name, email, and optionally phone. No addresses, no dates of
  birth, no photos in MVP.
- **Australian Privacy Principles** are the baseline for handling player contact details.
- **Timezone.** All times are stored in UTC and displayed in `Australia/Sydney`.
- **Accessibility.** Text contrast and touch target sizes meet WCAG 2.1 AA. Rating trend and
  win/loss MUST NOT be conveyed by colour alone.

## Development Workflow

1. Every feature follows the Spec Kit loop: `/speckit-specify` → `/speckit-clarify` →
   `/speckit-plan` → `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`.
2. `spec.md` describes behaviour only. Technology choices appear no earlier than `plan.md`.
3. A spec carrying unresolved `[NEEDS CLARIFICATION]` markers MUST NOT proceed to `/speckit-plan`.
4. One feature per branch, named `NNN-feature-slug`. Feature artifacts live in `specs/NNN-slug/`.
5. `/speckit-analyze` MUST be run and its findings addressed before `/speckit-implement`.
6. Main is always deployable.

## Governance

This constitution supersedes ad-hoc preferences expressed in a chat session. Where a prompt and
this document conflict, this document wins and the conflict is raised rather than resolved silently.

Amendments require: a stated reason, an updated version number, and a pass over open specs for
newly introduced violations.

Versioning is semantic — MAJOR for removing or redefining a principle, MINOR for adding one or
materially expanding guidance, PATCH for clarifications and wording.

**Version**: 1.4.0 | **Ratified**: 2026-08-17 | **Last Amended**: 2026-08-18

*1.1.0 — expanded principle VI with the concrete rating and rotation invariants following the
doubles-only, Americano-format, margin-sensitive rating decisions of 2026-08-17.*

*1.1.1 — adopted as the canonical constitution at `.specify/memory/constitution.md`; Spec Kit
command references corrected from `/speckit.x` to the `/speckit-x` form registered in this
repository. No principle changed.*

*1.2.0 — adopted `badminton_rating_algorithm.md` as the normative rating formula. Principle I
gains that reference, the non-match `RatingEvent` rule, and an explicit stance on the algorithm's
unresolved half-life decay. Principle III gains the persona-switch rule. Principle V names seeding
and override. Principle VI's rating test list was rewritten: the margin-cap assertion was removed
because the chosen algorithm has no cap, and assertions covering expectation, volatility, seeding,
and override were added. No principle was removed or redefined.*

*1.3.0 — closed the half-life decay question. Time decay is removed from the algorithm and Principle
I now forbids it absolutely, replacing the conditional clause. Principle I also gains the
placeholder-rating rule for unconfirmed players. Principle VI swaps the now-contradicted
"unrated player cannot be assigned" test for a midpoint-and-recompute test, and adds a
time-invariance regression test.*

*1.4.0 — closed the margin farming question. Principle VI regains a margin-cap assertion, now
applied to the performance delta rather than a raw score margin, and gains a zero-sum assertion
guarding the performance-delta symmetry fix. No open question now blocks planning for feature 001.*
