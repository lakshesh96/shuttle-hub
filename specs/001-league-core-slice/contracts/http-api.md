# Contract: HTTP API

**Surface**: API Gateway HTTP API → one Lambda | **Auth**: Cognito JWT authorizer on every route

---

## Ground rules

**No unauthenticated route exists** (FR-001). The JWT authorizer rejects unauthenticated requests
before the Lambda runs. There is no public read path, no share link, no health endpoint that leaks
league data.

**Authorisation is never taken from the token.** The JWT proves identity — `sub` becomes `playerId`.
The role is read from DynamoDB on every request that needs it (FR-004). A token claiming
`role: admin` is ignored.

**The persona switch is not transmitted.** It is client-side view state. The server neither receives
nor honours it (FR-012). An admin in Player view keeps every admin right.

**Contact details are filtered server-side.** `email` and `phone` are omitted from the serialised
response for anyone who is neither the owner nor an admin (FR-005) — not hidden by the client.

**Writes carry a version.** Any mutation of a session, match, or result includes the `version` it
read. A mismatch returns `409` with the current value (FR-105).

---

## Routes

### Identity and players

| Method | Path | Who | Notes |
|---|---|---|---|
| `GET` | `/me` | any | Own profile, role, active season rating, persona availability |
| `PATCH` | `/me` | any | Display name and phone. Name uniqueness enforced transactionally (FR-008) |
| `GET` | `/players` | any | Display name, rating, record. Contact details omitted unless admin |
| `GET` | `/players/{id}` | any | Same filtering |
| `POST` | `/players/{id}/role` | admin | Grant or revoke admin. Never self-grant (FR-003) |

### Seasons

| Method | Path | Who | Notes |
|---|---|---|---|
| `GET` | `/seasons` | any | |
| `POST` | `/seasons` | admin | |
| `GET` | `/seasons/{id}` | any | Includes settings and lock state |
| `PATCH` | `/seasons/{id}/settings` | admin | `409` once the first result is recorded (FR-016) |
| `POST` | `/seasons/{id}/join` | any | Carries a prior rating forward, or raises a seed task (FR-034, FR-035) |
| `GET` | `/seasons/{id}/standings` | any | Rating, W/L, matches played, provisional and unconfirmed flags |

### Sessions

| Method | Path | Who | Notes |
|---|---|---|---|
| `GET` | `/seasons/{id}/sessions` | any | |
| `POST` | `/seasons/{id}/sessions` | admin | |
| `GET` | `/sessions/{id}` | any | Whole night in one call — meta, attendees, rounds, matches |
| `PATCH` | `/sessions/{id}` | admin | Capacity change never evicts a registered player |
| `POST` | `/sessions/{id}/close` | admin | Force-finish. `409` + unscored match list unless `?force=true` (FR-022) |
| `POST` | `/sessions/{id}/reopen` | admin | Audited (FR-025) |
| `GET` | `/sessions/{id}/board` | any | Schedule board. Reads current round from the server every time (FR-099) |
| `GET` | `/sessions/{id}/points` | any | Session points winner, separate from standings (FR-094) |

### Registration

| Method | Path | Who | Notes |
|---|---|---|---|
| `POST` | `/sessions/{id}/registrations` | any | `registered` or `waitlisted` by capacity (FR-028) |
| `DELETE` | `/sessions/{id}/registrations/me` | any | Withdrawing promotes the waitlist head (FR-029) |
| `POST` | `/sessions/{id}/attendees` | admin | Walk-ups, including after registration closes (FR-031) |
| `PATCH` | `/sessions/{id}/registrations/{playerId}` | admin | `attended` / `no_show` (FR-032) |

### Rounds, matches, results

| Method | Path | Who | Notes |
|---|---|---|---|
| `POST` | `/sessions/{id}/rounds` | admin | Refuses a duplicate player, a non-attendee, or fewer than four attendees |
| `PUT` | `/matches/{id}/result` | **admin or a player in the match** | The one route open to non-admins (FR-062) |
| `PUT` | `/matches/{id}/outcome` | admin | Walkover, retirement, abandonment (FR-066) |

`PUT /matches/{id}/result` is where User Story 8 lives. The server verifies the caller is one of the
four assigned players or an admin (FR-063), and refuses a player's write once the session is closed
(FR-065). Both paths run identical rating logic (FR-064).

### Ratings and admin tasks

| Method | Path | Who | Notes |
|---|---|---|---|
| `GET` | `/seasons/{id}/players/{playerId}/ratings` | any | Rating event history, current generation |
| `GET` | `/tasks` | admin | Open tasks (FR-039) |
| `POST` | `/tasks/confirm` | admin | **Batch.** Accepts many `{taskId, rating}` pairs (FR-042) |
| `PUT` | `/seasons/{id}/players/{playerId}/rating` | admin | Override. Forward-only (FR-045) |

`POST /tasks/confirm` takes an array. A partial batch applies the filled entries and leaves the rest
open (FR-044). Each confirmation writes its own rating event, its own audit entry, and triggers its
own retroactive recompute (FR-043).

### Audit

| Method | Path | Who | Notes |
|---|---|---|---|
| `GET` | `/audit/me` | any | Entries affecting the caller (FR-103) |
| `GET` | `/audit` | admin | Everything |

---

## Status codes

| Code | Meaning here |
|---|---|
| `200` / `201` | |
| `400` | Failed schema validation. Bodies are validated with `zod` at the boundary |
| `401` | Missing or invalid token — returned by the authorizer, not our code |
| `403` | Authenticated but not permitted. Covers non-admin attempting an admin route, and a player scoring a match they are not in |
| `404` | Not found, or not visible to this caller |
| `409` | Version conflict, locked season settings, duplicate display name, or force-finish confirmation required |
| `422` | Domain rule violated — tied score, player twice in a round, rating outside 0–100 |

`403` and `404` are chosen deliberately: never confirm the existence of a record the caller may not
see.

---

## Response shape

```jsonc
// success
{ "data": { /* ... */ } }

// failure
{
  "error": {
    "code": "SESSION_HAS_UNSCORED_MATCHES",
    "message": "3 matches still need a score.",
    "details": { "matchIds": ["...", "...", "..."] }
  }
}
```

Machine-readable `code`, human-readable `message` — the message reaches a phone screen in a sports
hall, so it is written for a person standing on a court, not for a log file.

---

## Offline

Only `GET /sessions/{id}/board` and the current session's slice of `GET /me` are cached by the
service worker (FR-090). Everything else is network-only. Cached responses are marked stale in the
interface so nobody acts on an old round believing it is current.
