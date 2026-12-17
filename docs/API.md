# TraceLoop REST API Documentation

Base URL (local development): `http://localhost:5001/api`

## Standard Response Formats

### Success Response
```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {}
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error summary",
  "errors": [
    { "field": "email", "message": "Valid email is required" }
  ]
}
```

## Authentication Mechanism
Protected endpoints require a valid JWT supplied via the `HttpOnly` cookie `traceloop_token` (or `Authorization: Bearer <token>` header for API/test clients). Missing/invalid tokens return `401 Unauthorized`.

---

## 1. Health Endpoint

### `GET /api/health`
- **Auth:** Public
- **Success (`200`):** Returns `{ status: "ok", environment, database: "connected", timestamp }`
- **Degraded (`503`):** Returns `{ status: "degraded", database: "disconnected", ... }` when MongoDB is unreachable

---

## 2. Authentication Endpoints

### `POST /api/auth/register`
- **Auth:** Public (rate-limited by `authRateLimiter`)
- **Body:** `{ name, email, password (min 8), role? ("Tester" | "Developer"), jobTitle? }`
- **Note:** Public registration explicitly rejects `"Admin"` (`400 Bad Request`).
- **Success (`201`):** Sets `HttpOnly` cookie and returns `{ user }`.
- **Errors:** `400` validation error / Admin role rejected, `409` duplicate email, `429` rate limit exceeded.

### `POST /api/auth/login`
- **Auth:** Public (rate-limited by `authRateLimiter`)
- **Body:** `{ email, password }`
- **Success (`200`):** Sets `HttpOnly` cookie and returns `{ user }`.
- **Errors:** `401` invalid email/password or inactive account, `429` rate limit exceeded.

### `POST /api/auth/logout`
- **Auth:** Public
- **Success (`200`):** Clears `traceloop_token` cookie.

### `GET /api/auth/me`
- **Auth:** Required (`protect`)
- **Success (`200`):** Returns `{ user }`.

### `PUT /api/auth/me`
- **Auth:** Required (`protect`)
- **Body:** `{ name?, jobTitle? }`
- **Success (`200`):** Updates own profile and returns `{ user }`.

### `PUT /api/auth/password`
- **Auth:** Required (`protect`)
- **Body:** `{ currentPassword, newPassword (min 8) }`
- **Success (`200`):** Updates password hash and refreshes auth cookie.
- **Errors:** `401` current password incorrect.

---

## 3. User & Team Endpoints

### `GET /api/users`
- **Auth:** Required (`protect`)
- **Query Params:** `role` (`Admin` | `Developer` | `Tester`), `search`
- **Success (`200`):** `{ users }` (active team members sorted by name).

### `PATCH /api/users/:id/role`
- **Auth:** Required · Role: `Admin`
- **Body:** `{ role }` (`Admin` | `Developer` | `Tester`)
- **Success (`200`):** `{ user }`
- **Errors:** `400` invalid role or demoting last active Admin, `403` non-Admin, `404` user not found.

---

## 4. Project Endpoints

### `POST /api/projects`
- **Auth:** Required · Role: `Admin`
- **Body:** `{ name, description, key (2-8 uppercase alphanumeric starting with letter), status?, memberIds? }`
- **Success (`201`):** `{ project }`
- **Errors:** `400` validation / invalid member IDs, `403` non-Admin, `409` duplicate project key.

### `GET /api/projects`
- **Auth:** Required (`Admin` sees all; `Developer`/`Tester` see projects where they are owner or member)
- **Query Params:** `search`, `status`, `page` (default `1`), `limit` (default `20`, max `50`)
- **Success (`200`):** `{ projects, pagination }` (each project includes aggregated `bugStats: { totalBugs, openBugs, resolvedBugs }`).

### `GET /api/projects/:id`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Success (`200`):** `{ project }` (with `bugStats` including `criticalBugs`).
- **Errors:** `400` invalid ObjectId, `403` not a project member, `404` project not found.

### `PUT /api/projects/:id`
- **Auth:** Required · Role: `Admin`
- **Body:** `{ name?, description?, status? }`
- **Success (`200`):** `{ project }`

### `DELETE /api/projects/:id`
- **Auth:** Required · Role: `Admin`
- **Guarded Policy:** Rejects deletion (`409 Conflict`) if the project still has active non-deleted bugs (`status !== 'Closed'`).
- **Success (`200`):** Deletes project and associated closed/soft-deleted bugs, comments, activities, and counter.

### `POST /api/projects/:id/members`
- **Auth:** Required · Role: `Admin`
- **Body:** `{ userId }`
- **Success (`200`):** `{ project }` (logs `MEMBER_ADDED` activity).
- **Errors:** `404` user/project not found, `409` user already a member.

### `DELETE /api/projects/:id/members/:userId`
- **Auth:** Required · Role: `Admin`
- **Success (`200`):** `{ project }` (logs `MEMBER_REMOVED` activity).
- **Errors:** `400` cannot remove project owner, `404` user not in project.

---

## 5. Bug & Duplicate Detection Endpoints

### `POST /api/bugs/check-duplicates`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Body:** `{ projectId, title, description?, threshold? (0.1 - 0.9) }`
- **Success (`200`):**
  ```json
  {
    "advisoryOnly": true,
    "threshold": 0.25,
    "matches": [
      {
        "_id": "...",
        "bugKey": "PAY-001",
        "title": "...",
        "status": "In Progress",
        "severity": "Critical",
        "priority": "Urgent",
        "similarityScore": 0.62,
        "similarityPercent": 62,
        "isSuggestion": true
      }
    ]
  }
  ```

### `POST /api/bugs`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Content-Type:** `application/json` or `multipart/form-data` (optional file field `screenshot`)
- **Upload Constraints:** `.png`, `.jpg`, `.jpeg`, `.webp` only; extension must match MIME type; magic-byte signature verified; max `5 MB` (`MAX_UPLOAD_SIZE_MB`).
- **Body:** `{ projectId, title, description, severity?, priority?, assigneeId?, environment?, stepsToReproduce, expectedResult, actualResult, browserOs? }`
- **Success (`201`):** `{ bug }` (with atomic `bugKey` and transactional `BUG_CREATED` activity).
- **Errors:** `400` validation / invalid file signature / file > 5 MB / non-member assignee, `403` not a project member.

### `GET /api/bugs`
- **Auth:** Required (scoped to accessible projects; excludes `isDeleted: true`)
- **Query Params:** `project`, `status`, `severity`, `priority`, `assignee` (ObjectId or `"unassigned"`), `reporter`, `search`, `sortBy` (`createdAt` | `updatedAt` | `priority` | `severity`), `sortOrder` (`asc` | `desc`), `page`, `limit` (max `100`)
- **Success (`200`):** `{ bugs, pagination }`

### `GET /api/bugs/:id`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Success (`200`):** `{ bug }`
- **Errors:** `403` non-member, `404` missing or soft-deleted.

### `PUT /api/bugs/:id`
- **Auth:** Required · Permission: `Admin`, bug `reporter`, or bug `assignee` (within project)
- **Body:** `{ title?, description?, severity?, priority?, environment?, stepsToReproduce?, expectedResult?, actualResult?, browserOs? }`
- **Success (`200`):** `{ bug }` (logs `SEVERITY_CHANGED`, `PRIORITY_CHANGED`, or `BUG_UPDATED`).

### `PATCH /api/bugs/:id/status`
- **Auth:** Required · Permission: Project access + role-allowed workflow transition
  - `Admin`: all valid transitions
  - `Developer`: `Open`, `In Progress`, `In Review`, `Resolved`
  - `Tester`: `Closed`, `Reopened`
- **Body:** `{ status, resolutionSummary? }` (`resolutionSummary` min 5 chars required when `status === 'Resolved'`)
- **Success (`200`):** `{ bug }` (logs `BUG_RESOLVED`, `BUG_REOPENED`, or `STATUS_CHANGED`).
- **Errors:** `400` invalid workflow transition or missing resolution summary, `403` role forbidden for target status.

### `PATCH /api/bugs/:id/assign`
- **Auth:** Required · Role: `Admin` or `Developer` (within project)
- **Body:** `{ assigneeId }` (nullable to unassign)
- **Success (`200`):** `{ bug }` (logs `BUG_ASSIGNED`).
- **Errors:** `400` assignee is not a member of the project, `403` Tester forbidden.

### `DELETE /api/bugs/:id` (Soft Delete)
- **Auth:** Required · Permission: `Admin`, or bug `reporter` while `status === 'Open'`
- **Success (`200`):** Sets `isDeleted: true`, `deletedAt`, `deletedBy`, and logs `BUG_DELETED`.

---

## 6. Comments & Activity Endpoints

### `POST /api/bugs/:id/comments`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Body:** `{ content (1-2000 chars) }`
- **Success (`201`):** `{ comment }` (logs `COMMENT_ADDED`).

### `GET /api/bugs/:id/comments`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Success (`200`):** `{ comments }` (chronological).

### `PUT /api/comments/:id`
- **Auth:** Required · Permission: Comment `author` only
- **Body:** `{ content (1-2000 chars) }`
- **Success (`200`):** `{ comment }` (`isEdited: true`).
- **Errors:** `403` attempting to edit another user's comment.

### `DELETE /api/comments/:id`
- **Auth:** Required · Permission: Comment `author` or `Admin`
- **Success (`200`):** Permanently removes comment.

### `GET /api/bugs/:id/activities`
- **Auth:** Required · Permission: `Admin` or Project Member
- **Success (`200`):** `{ activities }` (reverse-chronological audit log for the bug).

### `GET /api/activities`
- **Auth:** Required (scoped to user's accessible projects)
- **Query Params:** `limit` (default `20`, max `50`)
- **Success (`200`):** `{ activities }`

---

## 7. Analytics Endpoints

### `GET /api/analytics/dashboard`
- **Auth:** Required (scoped to accessible projects, `isDeleted: false`)
- **Success (`200`):** `{ summary, bySeverity, byStatus, resolutionStats, recentBugs, recentlyUpdatedBugs }`

### `GET /api/analytics/bugs`
- **Auth:** Required (scoped to accessible projects, `isDeleted: false`)
- **Success (`200`):** `{ bySeverity, byStatus, byPriority, developerWorkload, resolvedVsUnresolved, avgResolutionTimeHours, resolutionTimeDefinition, recentBugs }`

### `GET /api/analytics/projects`
- **Auth:** Required (scoped to accessible projects, `isDeleted: false`)
- **Success (`200`):** `{ projects: [{ projectId, name, key, status, totalBugs, openBugs, resolvedBugs, criticalBugs, avgResolutionTimeHours }] }`

---

## 8. Static Upload Serving

### `GET /uploads/:filename`
- Served by `express.static` with `fallthrough: false`, `Content-Disposition: inline`, and Helmet `X-Content-Type-Options: nosniff`. Missing files return `404`.
