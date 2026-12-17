# TraceLoop — Software Bug Intelligence & Collaboration Platform

TraceLoop is a full-stack MERN (MongoDB, Express.js, React.js, Node.js) engineering collaboration platform for structured defect reporting, triage, workflow governance, text-similarity duplicate suggestions, Kanban execution, immutable audit trails, and real-time analytics.

---

## 1. Problem Statement

Software engineering teams frequently lose visibility across scattered bug reports in spreadsheets, chat threads, and emails. Incomplete reproduction steps, duplicate tickets, unclear severity/priority ownership, and unverified status transitions slow down triage and resolution.

TraceLoop centralizes defect tracking into a structured, role-aware engineering workspace where every issue follows an auditable lifecycle from report to verified resolution.

---

## 2. Key Features

- **Role-Based Access Control & Project Scoping:** Enforces `Admin`, `Developer`, and `Tester` roles plus project-membership isolation on every API route. Public registration permits `Tester` and `Developer` only; `Admin` accounts are provisioned via controlled seeding or Admin role promotion.
- **Atomic Sequential Bug Identifiers:** Generates race-free project keys (`PAY-001`, `PAY-002`) via MongoDB `Counter` increments inside Mongoose transactions.
- **Structured Defect Reporting & Hardened Uploads:** Captures environment, browser/OS, reproduction steps, expected/actual results, and optional screenshots validated by extension, MIME type, 5 MB limit, and magic-byte file signature checks.
- **Advisory Duplicate Detection:** Uses stopword-filtered, weighted Jaccard token similarity to surface potentially similar open issues before submission without blocking genuinely distinct reports.
- **Workflow Governance & Soft Deletion:** Enforces role-based status transitions, requires a `resolutionSummary` before marking bugs `Resolved`, soft-deletes bugs (`isDeleted: true`) to preserve audit trails, and blocks deletion of projects with active bugs.
- **Kanban Execution Board:** Four-column drag-and-drop board (`Open`, `In Progress`, `In Review`, `Resolved`) powered by `@hello-pangea/dnd` with backend persistence, resolution prompt, and automatic rollback on API failure.
- **Comments & Backend Activity Timeline:** Bug discussions with author-only editing, Admin moderation, and server-authored audit events (`BUG_CREATED`, `BUG_ASSIGNED`, `SEVERITY_CHANGED`, `STATUS_CHANGED`, `BUG_RESOLVED`, `COMMENT_ADDED`).
- **MongoDB Aggregation Analytics:** Live KPI cards, severity/status breakdowns, project comparisons, developer workload tables, and mean resolution time (`resolvedAt - createdAt`) calculated from real database records.
- **Modern Dark & Light SaaS UI:** Responsive Linear/Jira/Sentry-inspired interface with theme persistence, loading skeletons, empty states, confirmation dialogs, and toast notifications.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, JavaScript (ES6+), Tailwind CSS, React Router DOM v6, Axios, Recharts, Lucide React, `@hello-pangea/dnd` |
| **Backend** | Node.js, Express.js, Mongoose ODM, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `express-validator`, `express-rate-limit`, `helmet`, `cors`, `morgan`, `multer` v2 |
| **Database** | MongoDB / MongoDB Atlas (`mongodb-memory-server` `MongoMemoryReplSet` for isolated tests) |
| **Testing & Quality** | Jest, Supertest, ESLint |

---

## 4. Architecture Overview

```mermaid
flowchart LR
  User["Engineer / QA Browser"] --> React["React + Vite SPA\n(Axios withCredentials)"]
  React -->|"HTTPS / JSON + HttpOnly Cookie"| Express["Express.js REST API\n(Helmet, CORS, Rate Limit)"]
  Express --> AuthMW["JWT Cookie Auth &\nProject Membership RBAC"]
  AuthMW --> Controllers["Controllers & Validation\n(express-validator)"]
  Controllers --> Multer["Multer + Magic-Byte\nImage Validator"]
  Controllers --> Services["Service Layer\n(Bug ID Tx, Jaccard Dup Check,\nActivity Log, Analytics Agg)"]
  Services --> Atlas[("MongoDB Atlas\nUsers, Projects, Counters,\nBugs, Comments, Activities")]
```

Detailed architectural notes and trade-offs are documented in [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

---

## 5. Folder Structure

```text
traceloop-bug-intelligence/
├── backend/
│   ├── src/
│   │   ├── config/          # env.js (validation), db.js (Mongoose lifecycle)
│   │   ├── controllers/     # auth, user, project, bug, comment, activity, analytics
│   │   ├── middleware/      # auth, role/project access, rate limit, upload, validation, errors
│   │   ├── models/          # User, Project, Counter, Bug, Comment, Activity
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # bugIdService, duplicateDetectionService, activityService, analyticsService
│   │   ├── utils/           # ApiError, asyncHandler, apiResponse, statusTransitions, seed
│   │   ├── app.js           # Express pipeline
│   │   └── server.js        # Startup entrypoint
│   ├── tests/               # Jest + Supertest suites (isolated MongoMemoryReplSet)
│   ├── uploads/             # Local dev screenshot directory (.gitkeep only in Git)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/      # common, layout, dashboard, projects, bugs
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext
│   │   ├── hooks/           # useDebounce
│   │   ├── pages/           # 13 routed application pages
│   │   ├── routes/          # AppRoutes
│   │   ├── services/        # Centralized Axios client & domain services
│   │   └── utils/           # constants, formatters
│   ├── vercel.json
│   └── .env.example
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── CODE0_USAGE.md
│   └── INTERVIEW_PREPARATION.md
└── README.md
```

---

## 6. Database Models & Relationships

- **`User`:** Stores `name`, unique `email`, bcrypt-hashed `password` (`select: false`), `role` (`Admin` | `Developer` | `Tester`), `jobTitle`, `isActive`.
- **`Project`:** Stores `name`, `description`, unique uppercase `key` (`PAY`), `status`, `owner` (`User`), and `members` (`[{ user: User, addedAt }]`).
- **`Counter`:** Stores `{ _id: "bug_<projectId>", seq }` for atomic per-project bug key increments.
- **`Bug`:** References `project`, `reporter` (`User`), `assignee` (`User`), `deletedBy` (`User`). Stores `bugKey`, severity/priority/status enums, reproduction fields, validated `attachment` metadata, `resolutionSummary`, `resolvedAt`, and soft-delete flags (`isDeleted`, `deletedAt`).
- **`Comment`:** References `bug` and `author` (`User`), with `content` and `isEdited`.
- **`Activity`:** References `project`, optional `bug`, and `actor` (`User`), capturing immutable `actionType`, `description`, and `metadata`.

---

## 7. Authentication & Authorization Design

- **HttpOnly Cookie JWT:** Login and registration issue a signed JWT inside an `HttpOnly`, `SameSite` cookie (`traceloop_token`). The React SPA uses `withCredentials: true` and verifies sessions via `GET /api/auth/me` without storing tokens in `localStorage` or `sessionStorage`.
- **Rate Limiting & Restricted Registration:** `/api/auth/login` and `/api/auth/register` are rate-limited via `express-rate-limit`. Public registration rejects `Admin` role requests (`400`).
- **Two-Tier Authorization:** `authorize(...roles)` enforces role capability while `assertProjectAccess` and `getAccessibleProjectIds` enforce project-membership boundaries for `Developer` and `Tester` users.

---

## 8. Bug Lifecycle & Duplicate Detection

- **Status Workflow:** `Open` → `In Progress` / `In Review` / `Resolved` / `Closed`; `In Progress` ↔ `In Review` → `Resolved`; `Resolved` → `Closed` / `Reopened`; `Closed` → `Reopened`; `Reopened` → `In Progress` / `In Review` / `Resolved`. Transitioning to `Resolved` requires a `resolutionSummary` (min 5 characters).
- **Jaccard Duplicate Suggestions:** `POST /api/bugs/check-duplicates` strips punctuation/stopwords, computes weighted Jaccard similarity (`0.55 * titleJaccard + 0.45 * combinedJaccard`) against unresolved bugs in the selected project, and returns top matches above `DUPLICATE_SIMILARITY_THRESHOLD` (default `0.25`) strictly as advisory suggestions.

---

## 9. API Endpoint Overview

| Domain | Endpoints |
| :--- | :--- |
| **Health** | `GET /api/health` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/me`, `PUT /api/auth/password` |
| **Users** | `GET /api/users`, `PATCH /api/users/:id/role` |
| **Projects** | `POST /api/projects`, `GET /api/projects`, `GET /api/projects/:id`, `PUT /api/projects/:id`, `DELETE /api/projects/:id`, `POST /api/projects/:id/members`, `DELETE /api/projects/:id/members/:userId` |
| **Bugs** | `POST /api/bugs/check-duplicates`, `POST /api/bugs`, `GET /api/bugs`, `GET /api/bugs/:id`, `PUT /api/bugs/:id`, `PATCH /api/bugs/:id/status`, `PATCH /api/bugs/:id/assign`, `DELETE /api/bugs/:id` |
| **Collaboration** | `POST /api/bugs/:id/comments`, `GET /api/bugs/:id/comments`, `PUT /api/comments/:id`, `DELETE /api/comments/:id`, `GET /api/bugs/:id/activities`, `GET /api/activities` |
| **Analytics** | `GET /api/analytics/dashboard`, `GET /api/analytics/bugs`, `GET /api/analytics/projects` |

Full request/response contracts are documented in [docs/API.md](./docs/API.md).

---

## 10. Environment Variables

Never commit `.env` files. Copy `.env.example` in both `backend/` and `frontend/`:

### Backend (`backend/.env.example`)
- `PORT`: Backend HTTP port (default `5001` to avoid macOS Control Center conflict on `5000`)
- `NODE_ENV`: `development` | `test` | `production`
- `MONGODB_URI`: MongoDB Atlas connection URI (required outside `test` mode)
- `MONGODB_TEST_URI`: Optional isolated test DB URI (leave blank to use `MongoMemoryReplSet`)
- `JWT_SECRET`: Strong random secret (32+ chars)
- `JWT_EXPIRES_IN`: Token lifetime (default `7d`)
- `COOKIE_NAME`: Cookie name (`traceloop_token`)
- `CLIENT_URL`: Allowed frontend origin for CORS (`http://localhost:5173` locally, Vercel URL in production)
- `DUPLICATE_SIMILARITY_THRESHOLD`: Jaccard threshold between `0.1` and `0.9` (default `0.25`)
- `MAX_UPLOAD_SIZE_MB`: Max image size in MB (default `5`)
- `AUTH_RATE_LIMIT_WINDOW_MS` / `AUTH_RATE_LIMIT_MAX`: Auth rate-limiter window and request limit
- `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_DEMO_PASSWORD`: Used only by `npm run seed`

### Frontend (`frontend/.env.example`)
- `VITE_API_URL`: Backend API base URL (`http://localhost:5001/api` locally)

---

## 11. Local Installation & Running

### Prerequisites
- Node.js 20+ (tested on Node `v26.15.0` and npm `11.21.3`)
- A MongoDB Atlas cluster (or connection URI)

### Setup Steps

```bash
# 1. Install backend & frontend dependencies
cd backend && npm install
cd ../frontend && npm install

# 2. Configure environment files
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# Edit backend/.env with your MONGODB_URI, a generated JWT_SECRET, and seed passwords

# 3. Optional: Seed initial Admin, Developer, Tester, and sample projects/bugs (dev only)
cd backend && npm run seed
```

### Run Commands

```bash
# Terminal 1 — Backend API (http://localhost:5001)
cd backend && npm run dev

# Terminal 2 — Frontend Vite App (http://localhost:5173)
cd frontend && npm run dev
```

### Test & Build Commands

```bash
# Backend ESLint & isolated Jest + Supertest suite (MongoMemoryReplSet)
cd backend
npm run lint
npm test

# Frontend ESLint & Vite production build
cd frontend
npm run lint
npm run build
```

---

## 12. Deployment Readiness (Vercel + Render + MongoDB Atlas)

- **Database:** MongoDB Atlas cluster with dedicated least-privilege database user and rotated credentials.
- **Backend (Render Web Service):**
  - Root directory: `backend`
  - Build command: `npm install`
  - Start command: `npm start`
  - Health check path: `/api/health`
  - Required env vars: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL=https://<your-vercel-domain>`, `COOKIE_NAME=traceloop_token`, `DUPLICATE_SIMILARITY_THRESHOLD=0.25`, `MAX_UPLOAD_SIZE_MB=5`.
- **Frontend (Vercel):**
  - Root directory: `frontend` (includes [frontend/vercel.json](./frontend/vercel.json) SPA rewrite)
  - Build command: `npm run build`, Output: `dist`
  - Required env var: `VITE_API_URL=https://<your-render-service>.onrender.com/api`
- **Cross-Origin Cookies & Storage Notes:**
  - In `production`, cookies automatically set `Secure` and `SameSite=None` to support cross-origin Vercel → Render requests, with `trust proxy` enabled. Note that browsers with strict third-party cookie blocking (e.g., Safari ITP) may require hosting frontend and API under a shared parent domain or Vercel rewrite proxy.
  - **Uploads on Ephemeral Hosts:** Local disk storage (`backend/uploads/`) does **not** persist across Render restarts/redeploys. For production file attachments, replace `persistValidatedUpload` disk writes with managed object storage (e.g., AWS S3 / Cloudflare R2 / Cloudinary).

---

## 13. Screenshots & 5-Minute Demo Checklist

> Note: Genuine screenshots should be captured manually from the live running app (`http://localhost:5173`). No placeholder or fabricated screenshots are included.

### Screenshot Checklist
- [ ] **Login & Register:** Dark/light theme + restricted role selector (`docs/screenshots/01-login.png`)
- [ ] **Dashboard:** 6 KPI cards, Recharts severity/status charts, recent activity (`docs/screenshots/02-dashboard.png`)
- [ ] **Projects & Project Details:** Project grid, member manager, project stats (`docs/screenshots/03-projects.png`)
- [ ] **Bug Listing:** Search, filters, severity/priority badges (`docs/screenshots/04-bugs-list.png`)
- [ ] **Create Bug + Duplicate Suggestions:** Live similarity percentage matches (`docs/screenshots/05-duplicate-check.png`)
- [ ] **Bug Details:** Reproduction steps, comments, chronological activity timeline (`docs/screenshots/06-bug-details.png`)
- [ ] **Kanban Board:** 4 workflow columns with cards (`docs/screenshots/07-kanban.png`)
- [ ] **Analytics:** Project comparison, developer workload, avg resolution time (`docs/screenshots/08-analytics.png`)

### 5-Minute Live Demo Flow
1. **Auth & RBAC (45s):** Show `/register` excludes `Admin`; sign in as Admin; refresh page to prove `HttpOnly` cookie session persistence.
2. **Dashboard & Analytics (45s):** Walk through real MongoDB KPIs and Recharts visualizations; toggle dark/light theme.
3. **Projects & Membership (45s):** Open `Payment Gateway (PAY)`, show team members and project stats.
4. **Duplicate Detection & Bug Creation (60s):** On `/bugs/new`, type `"Checkout webhook retries fail"` under `PAY` to show `PAY-001` similarity suggestion, then submit a distinct bug.
5. **Kanban, Resolution & Audit Trail (75s):** Drag a bug on `/kanban`, resolve it via `ResolutionModal`, open `/bugs/:id` to show the comment thread and backend-generated activity timeline.

---

## 14. Known Limitations

- Local screenshot uploads write to `backend/uploads/` and are non-persistent on ephemeral PaaS containers unless migrated to object storage.
- Kanban board loads up to `100` active bugs per query.
- Cross-domain `HttpOnly` cookies (`Vercel` ↔ `Render`) require `SameSite=None; Secure` and can be affected by strict third-party cookie blocking without a shared domain proxy.
- Automated Chrome UI verification was not run in this environment because Chrome DevTools remote debugging was inactive; backend API integration (`22/22` Jest tests + live Atlas E2E script) and production Vite build were verified.

---

## 15. AI-Assisted Development Experience

- **Antigravity:** Used for architecture planning, incremental backend/frontend implementation, Jest + Supertest test generation, QA auditing, and documentation.
- **Code0 VS Code Extension:** Proposed engineering activities are prepared in [docs/CODE0_USAGE.md](./docs/CODE0_USAGE.md) and marked `[PENDING]` until executed directly inside Code0.
