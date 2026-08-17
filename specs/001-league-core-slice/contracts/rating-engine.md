# Contract: Rating Engine

**Package**: `packages/rating-engine` | **Runtime dependencies**: none, enforced by an empty
`dependencies` block in its `package.json`

This is the one module in the system that the constitution singles out. Principle I: a pure function
of `(current ratings, match result, season settings)` that performs no I/O, reads no clock, and
consults no randomness. The formula it implements is `badminton_rating_algorithm.md`, which is
normative — this contract describes the boundary, not the maths.

---

## Types

```ts
type Rating = number;              // 0–100 inclusive, one decimal place

interface SeasonSettings {
  scaleFactor: number;             // SF, default 2.0
  kFactor: number;                 // K, default 0.5
  marginCap: number;               // δ_max, default 5
  volatilityMultiplier: number;    // V_M, default 2.0
  provisionalThreshold: number;    // default 5
  pointsToWin: number;             // default 21
}

interface PlayerState {
  playerId: string;
  rating: Rating;
  completedMatches: number;        // drives provisional status
}

interface MatchInput {
  sideA: [PlayerState, PlayerState];
  sideB: [PlayerState, PlayerState];
  pointsA: number;
  pointsB: number;
}

interface PlayerDelta {
  playerId: string;
  ratingBefore: Rating;
  ratingAfter: Rating;
  delta: number;
  volatilityApplied: number;       // 1.0 or the season's V_M
  clamped: boolean;                // true if the result hit 0 or 100
}

interface MatchOutcome {
  baseDelta: number;               // signed, from side A's perspective, post-cap
  expectedDifferential: number;    // D_E, exposed for display and testing
  actualDifferential: number;      // D_A
  capApplied: boolean;             // true when |δ| exceeded marginCap
  deltas: [PlayerDelta, PlayerDelta, PlayerDelta, PlayerDelta];
}
```

## Functions

```ts
function rateMatch(input: MatchInput, settings: SeasonSettings): MatchOutcome;
```

Computes one match. Pure. Given identical arguments it returns an identical result, forever.

```ts
function replaySeason(
  ledger: readonly LedgerEntry[],
  settings: SeasonSettings
): SeasonReplayResult;
```

Folds the engine over an ordered ledger from an empty starting state, returning every rating event
it would produce and the final rating per player. This is the function that satisfies FR-075 and
SC-004, and it is the same code path a live match update uses — there is no second implementation to
drift out of sync.

## Guarantees

The engine **must not**:

- import anything from `node:*`, the AWS SDK, or any I/O library
- call `Date.now()`, `new Date()`, or read any clock
- call `Math.random()` or any source of entropy
- mutate its arguments
- throw on valid input within the documented ranges

The engine **must**:

- return `baseDelta` such that side A's gain equals side B's loss exactly, before volatility
- clamp δ to `±marginCap` before it reaches any rating
- clamp every resulting rating to 0–100 and flag `clamped` when it does
- apply each player's own volatility multiplier, so partners may receive different final deltas
- be deterministic across process restarts and machines

## Callers must handle, because the engine does not

These are deliberately outside the pure boundary:

- **Walkovers, retirements, abandonments.** The caller does not invoke the engine at all. No rating
  event, no increment to `completedMatches` (FR-084).
- **The unconfirmed placeholder.** The caller substitutes 50.0 as the player's rating before calling.
  The engine has no concept of confirmed versus unconfirmed.
- **Persistence, ordering, generations, audit.** All caller concerns.

## Test obligations

Principle VI requires these written before implementation:

- Golden-file replay of a full simulated season, fixtures stored as readable JSON under
  `packages/rating-engine/tests/golden/`
- Property tests via `fast-check` for: zero-sum, cap saturation, expectation monotonicity, underdog
  gain on a narrow loss, volatility ordering, scale clamping, and time invariance
- Explicit cases for every numbered invariant in `data-model.md` §6 that falls inside the engine
