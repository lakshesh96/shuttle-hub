---
name: DUPR-Style Badminton Rating Algorithm
description: A rotational doubles rating system based on DUPR logic, adapted for 21-point rally-scoring badminton.
---

# DUPR-Style Badminton Rating Algorithm

This algorithm adapts the Dynamic Universal Pickleball Rating (DUPR) logic for badminton. It focuses on rally-scoring to 21, rewarding players for performance relative to expected point differentials.

## 1. Core Principles
*   **Performance vs. Expectation:** The rating system predicts the expected point spread of a match based on the average rating of the two teams.
*   **Result-Based Adjustment:** The actual point spread is compared to the expected spread. If a team performs better than expected (e.g., a close loss or an underdog win), their ratings increase; if they underperform, their ratings decrease.
*   **Rotational Equity:** In a rotating partner environment, individual skill is extracted over time by averaging performance across all pairings.

## 2. Mathematical Parameters

### A. Team Rating Calculation
The Team Rating ($R_T$) is the arithmetic mean of the two players' individual ratings ($R_1, R_2$):
$R_T = (R_1 + R_2) / 2$

### B. Expected Point Differential ($D_E$)
Since badminton is rally-scoring to 21, the algorithm predicts the point spread based on the rating gap between Team A and Team B.
*   **Scale Factor ($SF$):** Define the rating gap that results in an expected 21-0 blowout. For a 0–100 scale, an $SF$ of 2.0 is a reasonable baseline (every 2 points of rating difference shifts the expected score by roughly 1 point).
*   Formula: $D_E = (R_{TA} - R_{TB}) / SF$

### C. Expected Scoreline *(display only)*
For showing a predicted result in the interface:
$E_A = 21 + D_E$, $E_B = 21 - D_E$, both clamped between 0 and 21.

This is a presentation aid and is **not** an input to the rating maths. Clamping it destroys the
symmetry between the two teams — a favourite whose expected score clamps to 21 registers no
overperformance no matter what they do — so the adjustment below works from the differential
instead.

### D. Rating Adjustment ($\Delta R$)
Compare the **actual** point differential to the **expected** point differential.
*   **Actual Point Differential:** $D_A = A_A - A_B$
*   **Performance Delta ($\delta$):** $\delta = D_A - D_E$
*   **Margin Cap ($\delta_{max}$):** Clamp $\delta$ to $\pm\delta_{max}$ before it reaches the rating. For a 0–100 scale, $\delta_{max} = 5$ is recommended. Beyond this the score no longer moves the rating, so running up a lead against a weak pair earns nothing (see §5).
*   **K-Factor ($K$):** The maximum rating shift per match. DUPR uses a conservative cap to prevent extreme volatility. For a 0-100 scale, $K = 0.5$ is recommended.
*   $\Delta R = clamp(\delta, \pm\delta_{max}) * K / 21$ (normalized by the game total)

$\Delta R$ is applied positively to both members of Team A and negatively to both members of Team B,
so every match is zero-sum before the per-player volatility multiplier is applied.

## 3. Handling Volatility and New Players

### The "Cold Start" (Seeding)
*   Seed initial players based on known skill level (0-100 scale). An admin sets this value; there is
    no automatic starting rating.
*   **Playing before confirmation:** if a result is entered for a player whose starting rating has not
    yet been confirmed by an admin, treat their rating as the **scale midpoint, 50.0**, so the match
    can be rated immediately. This placeholder is provisional: when the admin confirms the real
    starting rating, it replaces the 50.0 and every match the player has appeared in is recomputed
    from their first match forward.
*   **Unrated/New Players:** Assign a "Volatility Multiplier" ($V_M$) of 2.0 to any player with fewer than 5 recorded matches. This allows their rating to reach its "true" level faster.
*   Once a player hits 5 matches, $V_M$ returns to 1.0.

### No Time Decay *(decided 2026-08-17)*
This algorithm previously specified a half-life weighting of older matches,
$W = 0.5^{(days\_since\_match / 56)}$. **It has been removed.**

*   A player's rating is a function of results only, never of how long ago they were played.
*   Missing three weeks costs a player nothing, and a rating recomputed tomorrow with no new matches
    is identical to the one computed today.
*   This keeps the engine a pure function of $(ratings, result, settings)$, satisfying constitution
    Principle I, which forbids the rating engine from reading a clock.

Timestamps are still stored on every match and rating event — for audit, ordering, and replay — but
they are never an input to the maths.

## 4. Execution Workflow
1.  **Match Start:** Retrieve $R_1, R_2, R_3, R_4$. Calculate $R_{TA}$ and $R_{TB}$.
2.  **Match End:** Input $A_A$ and $A_B$.
3.  **Calculate $\delta$:** Take the actual differential $D_A = A_A - A_B$, subtract the expected
    differential $D_E$, and clamp the result to $\pm\delta_{max}$.
4.  **Apply $\Delta R$:** Update each player's rating: $R_{new} = R_{old} + (\Delta R * V_M)$.
    The base $\Delta R$ is computed once per team and applied to both its members; $V_M$ is each
    player's own, so two partners can receive different final adjustments off the same result.
5.  **Clamp:** Constrain $R_{new}$ to the 0–100 scale.
6.  **Log:** Store the match result, the resulting rating events, and their timestamps, for audit
    and replay. Timestamps are not an input to any future calculation.

## 5. Margin Capping *(decided 2026-08-17)*

Because performance-versus-expectation is the whole rating signal, every extra point of margin would
otherwise be worth rating — and in a small social league that rewards running up the score against a
weaker pair, which is corrosive in exactly the setting this system serves.

Between two evenly matched teams, uncapped, the winners' gain scales like this:

| Score | $\delta$ | $\Delta R$ uncapped | $\Delta R$ at $\delta_{max}=5$ |
|---|---|---|---|
| 21–19 | 2 | +0.048 | +0.048 |
| 21–16 | 5 | +0.119 | +0.119 |
| 21–15 | 6 | +0.143 | +0.119 |
| 21–10 | 11 | +0.262 | +0.119 |
| 21–5 | 16 | +0.381 | +0.119 |
| 21–0 | 21 | +0.500 | +0.119 |

Uncapped, a blowout is worth ten times a close win. Capped at 5, everything from 21–16 onwards is
worth the same, so there is nothing to gain from a cruel scoreline and the incentive disappears.

The cap is applied to $\delta$ rather than to $D_A$ deliberately. Capping the actual differential
alone would let a favourite expected to win by 12 *lose* rating for winning by 20, because their
capped actual would fall below their uncapped expectation. Clamping the difference cannot misbehave
in that way.

**Known cost:** a player seeded far below their true level converges more slowly, because their
genuine blowouts are capped along with everyone else's. The volatility multiplier of 2.0 for their
first five matches absorbs most of this.
