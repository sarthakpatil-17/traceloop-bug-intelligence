# TraceLoop — Technical Interview Preparation Guide

This guide connects every architectural decision in TraceLoop directly to the implemented codebase so you can explain and defend it clearly in a technical interview.

---

## 1. Core Architecture & Stack Choices

- **Why TraceLoop was built:** Teams often track bugs across spreadsheets, Slack/chat, and email, causing missing reproduction steps, duplicate tickets, unclear severity/priority, and zero audit history. TraceLoop enforces structured reporting, automated similarity suggestions, role-gated transitions, and real-time quality metrics.
- **Why MERN (MongoDB, Express, React, Node.js):** Single-language JavaScript (ES6+) across client and server reduces context switching, JSON flows natively from MongoDB documents to Express REST responses to React state, and the ecosystem provides mature libraries for security (`helmet`, `bcryptjs`, `jsonwebtoken`, `express-rate-limit`), charts (`recharts`), and Kanban drag-and-drop (`@hello-pangea/dnd`).
- **Why MongoDB + Mongoose:** Bugs contain rich embedded structures (like `attachment` metadata and `Project.members` arrays) and benefit from flexible aggregation pipelines for analytics. Mongoose adds schema-level validation, `timestamps`, indexes, pre-save password hooks (`User.js`), and `ObjectId` references.

---

## 2. Authentication & Security

- **How JWT HttpOnly Cookie Auth Works:**
  1. On `POST /api/auth/login` or `/register`, `authController.js` signs a JWT (`{ sub: user._id, role }`) and sends it in an `HttpOnly`, `SameSite` cookie (`traceloop_token`).
  2. Axios (`frontend/src/services/api.js`) sets `withCredentials: true` so the browser sends the cookie automatically.
  3. On page load, `AuthContext.jsx` calls `GET /api/auth/me` to restore user state in memory—no JWT is ever stored in `localStorage` or `sessionStorage`.
  4. `authMiddleware.js` (`protect`) reads `req.cookies[env.cookieName]` (with Bearer fallback for API tools), verifies the signature, and loads the active `User`.
  5. `POST /api/auth/logout` clears the cookie on the server.
- **Why `HttpOnly` Cookie vs `localStorage`:** `localStorage` is readable by any injected XSS script. `HttpOnly` cookies cannot be accessed via `document.cookie`, at the trade-off of requiring `SameSite=None; Secure` and CORS `credentials: true` across separate origins.

---

## 3. Authorization & Project Membership

- **Role-Based Access Control (RBAC):** `authorize(...allowedRoles)` in `roleMiddleware.js` guards Admin-only operations (creating/updating/deleting projects, managing project members, updating user roles in `userRoutes.js`) and restricts bug assignment (`PATCH /api/bugs/:id/assign`) to `Admin` and `Developer`.
- **Project Membership Enforcement:** Roles alone are not enough—a Developer on Project A shouldn't read private bugs in Project B. `assertProjectAccess(user, projectId)` and `getAccessibleProjectIds(user)` verify `project.hasMember(user._id)` (owner or member) for `Developer` and `Tester`, scoping `/api/projects`, `/api/bugs`, `/api/activities`, and `/api/analytics/*` on the backend.

---

## 4. Atomic Bug IDs & MongoDB Transactions

- **Problem:** Doing `countDocuments() + 1` in JavaScript causes a race condition where two concurrent requests generate the same `PAY-001` key.
- **Solution (`bugIdService.js`):** `generateNextBugKey` runs `Counter.findOneAndUpdate({ _id: "bug_" + projectId }, { $inc: { seq: 1 } }, { new: true, upsert: true, session })`. MongoDB guarantees `$inc` is atomic at the document level.
- **Why Transactions (`runInTransaction`):** Creating a bug touches three documents: `Counter` (increment), `Bug` (insert), and `Activity` (`BUG_CREATED` insert). Wrapping them in `session.withTransaction(...)` ensures all three commit together or roll back cleanly on failure (with a graceful fallback if a dev connects to a standalone non-replica-set `mongod`).

---

## 5. Duplicate Detection (Weighted Jaccard Similarity)

- **How it works (`duplicateDetectionService.js`):**
  1. Lowercases text, strips punctuation, removes common English stopwords, and builds token `Set`s.
  2. Compares against up to 200 recent open/unresolved (`status` not `Resolved`/`Closed`, `isDeleted: false`) bugs in the **same project**.
  3. Calculates $J(A, B) = |A \cap B| / |A \cup B|$ separately for the title and combined `(title + description)`, weighted `0.55 * titleScore + 0.45 * combinedScore`.
  4. Filters matches above `DUPLICATE_SIMILARITY_THRESHOLD` (default `0.25`) and returns top 5 as non-blocking suggestions (`advisoryOnly: true`).
- **Why Weighted Jaccard:** Transparent, deterministic, fast in-process for project-scoped bugs, requires no external ML service or embedding index, and weights concise bug titles higher than verbose stack traces.

---

## 6. Kanban Persistence, Activity Timeline, Uploads, Analytics & Error Handling

- **Kanban Drag-and-Drop (`KanbanPage.jsx`):** Uses `@hello-pangea/dnd`. Before persisting, it validates the transition against `ALLOWED_STATUS_TRANSITIONS` and `ROLE_ALLOWED_TARGETS`. Dropping into `Resolved` opens `ResolutionModal` to enforce a `resolutionSummary`. Other moves update UI optimistically, call `PATCH /api/bugs/:id/status`, and restore the pre-drag snapshot if the API fails.
- **Activity Timeline (`activityService.js`):** Generated strictly server-side inside controllers/transactions (`BUG_CREATED`, `BUG_ASSIGNED`, `SEVERITY_CHANGED`, `PRIORITY_CHANGED`, `STATUS_CHANGED`, `BUG_RESOLVED`, `BUG_REOPENED`, `BUG_DELETED`, `COMMENT_ADDED`), never trusted from client payloads.
- **Screenshot Upload Security (`uploadMiddleware.js`):** Uses `multer.memoryStorage()` (5 MB limit) so unvalidated files never touch disk, validates extension-to-MIME matching (`ALLOWED_MIME_BY_EXT`), verifies raw magic-byte headers (`PNG`, `JPEG`, `WEBP`), writes with `crypto.randomUUID()` filenames, and serves with `X-Content-Type-Options: nosniff`.
- **Analytics Aggregation (`analyticsService.js`):** Uses MongoDB `$match`, `$group`, and `$lookup` over `isDeleted: false` bugs in accessible projects. Average resolution time is computed with `$avg` over `(resolvedAt - createdAt)` in hours for `Resolved`/`Closed` bugs.
- **Centralized Error Handling (`errorMiddleware.js` + `asyncHandler.js`):** Controllers use `asyncHandler` to forward rejected promises to `errorHandler`, which normalizes `ApiError`, Mongoose `CastError` (`400`), `ValidationError` (`400`), duplicate key `11000` (`409`), `MulterError` (`400`), JWT errors (`401`), and static `err.status` (`404`) without leaking stack traces in production.
- **Automated Testing (`backend/tests/`):** Uses Jest + Supertest against `MongoMemoryReplSet` (`mongodb-memory-server`), testing real MongoDB transactions, indexes, RBAC, duplicate detection, and magic-byte upload checks in complete isolation from dev/Atlas data.

---

## 7. Real Challenges Discovered & Fixed During Development

1. **macOS Port 5000 Conflict:** macOS `ControlCenter` (`AirPlay Receiver`) binds `*:5000`, causing `EADDRINUSE`. Fixed by configuring port `5001` cleanly across `.env`, `.env.example`, and `VITE_API_URL`.
2. **Upload MIME/Extension Mismatch Bypass:** Separate allowlist sets initially allowed `.png` + `image/jpeg` + JPEG bytes to pass `fileFilter`. Fixed with `ALLOWED_MIME_BY_EXT` requiring exact extension-to-MIME pairing.
3. **Missing Upload Returning 500 Instead of 404:** `express.static(..., { fallthrough: false })` emits `err.status = 404` rather than `err.statusCode`. Updated `errorMiddleware.js` to check `err.statusCode || err.status || 500` and added a Jest regression test.

---

## 8. Likely Interviewer Follow-Up Questions

1. **Q: Why didn't you block bug submission when duplicate similarity is high?**
   *A:* Text similarity can produce false positives when two distinct bugs affect the same feature (e.g., two different checkout failures). Treating matches as advisory suggestions preserves velocity while still preventing accidental duplicates.
2. **Q: How would you scale duplicate detection if a project grew to 100,000 bugs?**
   *A:* Fetching 200 recent open bugs works well for small-to-medium teams. At scale, I would pre-filter candidates using a MongoDB `$text` index or Atlas Search (`$search`) to retrieve the top 50–100 lexical candidates before scoring, or store normalized token arrays.
3. **Q: What happens to uploaded screenshots if you deploy the backend on Render?**
   *A:* Render uses an ephemeral filesystem, so `backend/uploads/` resets on deploys/restarts. For production persistence, `persistValidatedUpload` should stream the validated buffer to S3, Cloudflare R2, or Cloudinary and store the remote URL.
4. **Q: Why soft-delete bugs instead of `deleteOne()`?**
   *A:* Hard-deleting bugs creates dangling `Activity` and `Comment` references and erases audit history. Soft deletion (`isDeleted: true`, `deletedAt`, `deletedBy`) removes the bug from active boards and metrics while keeping compliance/audit records intact.
5. **Q: What would you improve with more time?**
   *A:* Add real-time WebSocket updates (Socket.io) on the Kanban board and bug details, object-storage integration for attachments, email/webhook notifications on assignment, and Playwright end-to-end browser tests in CI.
