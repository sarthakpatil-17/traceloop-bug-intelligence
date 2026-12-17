# TraceLoop System Architecture & Engineering Design

## 1. Backend Organization (MVC + Service Layer)

TraceLoop separates HTTP transport concerns from domain logic:
- **`routes/`**: Defines REST endpoints, role requirements, and `express-validator` schemas.
- **`middleware/`**: Enforces JWT extraction (`authMiddleware`), RBAC & project-membership checks (`roleMiddleware`), rate limiting (`rateLimitMiddleware`), multipart validation + magic-byte checks (`uploadMiddleware`), validation error formatting (`validateMiddleware`), and unified error responses (`errorMiddleware`).
- **`controllers/`**: Parses validated requests, orchestrates services/models, and formats uniform `{ success, message, data }` responses via `asyncHandler`.
- **`services/`**: Encapsulates reusable business logic:
  - `bugIdService.js`: Atomic per-project counters and Mongoose replica-set transactions.
  - `duplicateDetectionService.js`: Stopword-filtered weighted Jaccard text similarity.
  - `activityService.js`: Server-authored immutable audit log writer.
  - `analyticsService.js`: MongoDB aggregation pipelines.
- **`models/`**: Mongoose schemas, validation rules, password hooks, and query indexes.

---

## 2. MongoDB Collections & Relationships

```text
User (1) ──────< Project.owner / Project.members[].user
Project (1) ───< Bug.project (1) ───< Comment.bug
Bug.reporter ──> User            └──< Activity.bug
Bug.assignee ──> User
Counter._id ("bug_<projectId>") ──> sequential Bug.bugKey ("PAY-001")
```

Indexes are defined on `User.email` (unique), `Project.key` (unique), `Bug.bugKey` (unique), `{ project, isDeleted, status }`, `{ assignee, isDeleted, status }`, `{ severity, priority, isDeleted }`, `{ bug, createdAt }` on `Comment` and `Activity`.

---

## 3. JWT HttpOnly Cookie Authentication & Trade-offs

- **Design:** On login/register, `authController.js` signs a JWT (`{ sub, role }`) and sets it inside an `HttpOnly` cookie (`traceloop_token`). Axios sends `withCredentials: true`, and `AuthContext` boots by calling `GET /api/auth/me`. `localStorage` and `sessionStorage` are never used for tokens.
- **Trade-offs:**
  - *Pros:* Prevents JavaScript XSS attacks from reading the JWT (`document.cookie` cannot access `HttpOnly` cookies). `POST /api/auth/logout` performs genuine server-side cookie clearing.
  - *Cons / Mitigations:* Cross-domain deployments (`Vercel` frontend + `Render` backend) require `SameSite=None; Secure`, which strict privacy browsers (e.g., Safari ITP) may block unless hosted behind a shared parent domain or Vercel rewrite proxy. CSRF exposure is mitigated via `SameSite` policy, strict CORS origin allowlisting (`CLIENT_URL`), and JSON-only mutation endpoints.

---

## 4. Two-Tier Authorization (RBAC + Project Membership)

- **Role Middleware (`authorize(...roles)`):** Blocks `Developer`/`Tester` from Admin-only actions (`POST /api/projects`, `PATCH /api/users/:id/role`, project member management).
- **Resource/Project Membership (`assertProjectAccess` & `getAccessibleProjectIds`):** Even if a user holds a valid JWT, `Developer` and `Tester` queries are scoped exclusively to projects where they are `owner` or in `members`. Attempting to read/mutate another project's bug, comment, or activity returns `403 Forbidden`.

---

## 5. Transactional Bug Creation & Atomic Bug IDs

- **Problem:** Computing `count + 1` in application memory causes duplicate `bugKey` collisions under concurrent requests.
- **Solution:** `generateNextBugKey` uses MongoDB's atomic `Counter.findOneAndUpdate({ _id: "bug_<projectId>" }, { $inc: { seq: 1 } }, { new: true, upsert: true, session })`.
- **Transactions:** `runInTransaction` wraps counter increment, `Bug.create`, and `Activity.create` inside `session.withTransaction(...)` on replica sets (MongoDB Atlas and `MongoMemoryReplSet`). If connected to a standalone non-replica-set `mongod` (`IllegalOperation` code `20`), it falls back gracefully so local standalone setups remain usable.

---

## 6. Bug Lifecycle & Safe Deletion

- **Workflow Enforcement (`statusTransitions.js`):** Explicit transition graph prevents invalid jumps (e.g., `Closed` → `Reopened` only). Role mapping ensures only `Developer`/`Admin` move issues to `In Progress`/`In Review`/`Resolved`, and `Tester`/`Admin` close or reopen verified fixes. Marking `Resolved` requires a `resolutionSummary` (min 5 chars) and records `resolvedAt`.
- **Soft Deletion:** `DELETE /api/bugs/:id` sets `isDeleted: true`, `deletedAt`, `deletedBy` and logs `BUG_DELETED`, hiding the bug from active views/analytics while preserving audit trails.
- **Guarded Project Deletion:** `DELETE /api/projects/:id` rejects with `409 Conflict` if active (`status !== 'Closed'`, `isDeleted: false`) bugs remain.

---

## 7. Advisory Duplicate Detection Algorithm

- `duplicateDetectionService.js` normalizes text (lowercase, alphanumeric tokenization, stopword removal) and calculates:
  $$\text{score} = 0.55 \cdot J(\text{title}_A, \text{title}_B) + 0.45 \cdot J(\text{text}_A, \text{text}_B)$$
  where $J(A, B) = \frac{|A \cap B|}{|A \cup B|}$.
- Compares against up to 200 recent open/unresolved bugs within the **same project**, filters by `DUPLICATE_SIMILARITY_THRESHOLD` (default `0.25`, configurable `0.10–0.90`), and returns top 5 matches as **non-blocking suggestions** (`advisoryOnly: true`).

---

## 8. Hardened File Upload Validation

1. Multer buffers uploads in memory (`5 MB` max, `files: 1`) — unsafe files never touch disk.
2. `fileFilter` verifies extension (`.png`, `.jpg`, `.jpeg`, `.webp`) and requires an exact extension-to-MIME match (`ALLOWED_MIME_BY_EXT`).
3. `persistValidatedUpload` inspects raw magic bytes (`PNG`, `JPEG`, `RIFF...WEBP`) to block disguised HTML/SVG/executables.
4. Valid files are written using `crypto.randomUUID()` filenames and served with `X-Content-Type-Options: nosniff` (Helmet) and `Content-Disposition: inline`.

---

## 9. Analytics Aggregation

`analyticsService.js` runs scoped MongoDB `$match` / `$group` / `$lookup` pipelines over non-deleted bugs in accessible projects.
- **Average Resolution Time:** Mean of `(resolvedAt - createdAt)` in hours across all bugs with `status` in `['Resolved', 'Closed']` and `resolvedAt != null`, returning `0` when empty.

---

## 10. Deployment Architecture & Production Considerations

- **Recommended Stack:** Frontend on **Vercel**, Backend on **Render** (Node Web Service), Database on **MongoDB Atlas**.
- **Object Storage Recommendation:** Ephemeral container filesystems (e.g., Render) wipe `backend/uploads/` on deploys/restarts. Before production use with real user attachments, integrate S3-compatible storage (AWS S3, Cloudflare R2, or Cloudinary) inside `persistValidatedUpload`.
- **Production Safety Checklist:** Rotate Atlas DB password & seeded demo credentials; keep `ALLOW_PRODUCTION_SEED` unset; configure `CLIENT_URL` to exact HTTPS Vercel origin; verify `/api/health` returns `200`.
