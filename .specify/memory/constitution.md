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
-->

# SmashLeague Constitution

Non-negotiable principles for every spec, plan, task, and pull request in this repository.
`/speckit-plan` and `/speckit-analyze` check proposals against this document. A violation is
either fixed or explicitly justified in the plan's Complexity Tracking table — never silently
ignored.

## Core Principles

### I. Ratings Are Deterministic and Replayable

The rating engine is a pure function of `(current ratings, match result, season settings)`.
It performs no I/O, reads no clock, and consults no randomness. Every rating change is persisted
as an immutable `RatingEvent` recording match, before, after, delta, and reason.

Rebuilding all ratings from the ordered match history MUST reproduce current ratings exactly.
A corrected historical result MUST trigger a recompute from that point forward, not an in-place
patch of a running total.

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
actor, timestamp, and before/after values, and MUST be visible to affected players.

Destructive operations are soft deletes. Nothing that a player can see disappears without a trace.

*Rationale:* the admins also compete. Trust requires that their power over the standings is
visible, not merely well-intentioned.

### VI. Test-First Where the Logic Actually Lives

Two areas MUST have tests written before implementation:

1. **The rating engine** — golden-file tests over a full simulated season, plus tests asserting:
   an unexpected win moves ratings more than an expected one; margin beyond the configured cap
   changes nothing; a walkover produces no `RatingEvent`; and replaying a season's results from
   scratch reproduces current ratings exactly.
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

**Version**: 1.1.1 | **Ratified**: 2026-08-17 | **Last Amended**: 2026-08-17

*1.1.0 — expanded principle VI with the concrete rating and rotation invariants following the
doubles-only, Americano-format, margin-sensitive rating decisions of 2026-08-17.*

*1.1.1 — adopted as the canonical constitution at `.specify/memory/constitution.md`; Spec Kit
command references corrected from `/speckit.x` to the `/speckit-x` form registered in this
repository. No principle changed.*
