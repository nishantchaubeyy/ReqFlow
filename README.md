# ReqFlow

API management and testing platform (Postman-style) built with the MERN stack.
Requests are executed **on the server** behind an SSRF guard, so the backend can
never be coaxed into reaching internal addresses. JWT auth, collections, saved
requests and a searchable, replayable request history.

## Stack

| Layer    | Tech |
|----------|------|
| Frontend | React 18 + Vite 5, plain CSS (dark developer theme) |
| Backend  | Node.js, Express 4 |
| Database | MongoDB via Mongoose 8 |
| Auth     | JWT (1 h expiry), bcrypt cost 12 |
| Tests    | Jest + Supertest + mongodb-memory-server |

## Project structure

```
reqflow/
├── client/          # React + Vite single-page app
│   └── src/
│       ├── components/   # Layout, RequestBuilder, ResponseViewer,
│       │                 # CollectionsPanel, HistoryPanel, KeyValueEditor
│       ├── context/      # AuthContext (JWT session)
│       ├── hooks/        # useCollections, useHistory
│       ├── pages/        # Login, Register, Workspace
│       ├── services/     # axios instance + error flattening
│       └── styles/       # global.css (dark theme, responsive)
├── server/          # Express REST API
│   └── src/
│       ├── config/       # env, db
│       ├── controllers/  # auth, execute, collections, requests, history
│       ├── middleware/   # auth, validate, rateLimit, errorHandler
│       ├── models/       # User, Collection, Request, History
│       ├── routes/       # /api router tree
│       ├── services/     # urlGuard (SSRF), executeRequest
│       └── utils/        # ApiError, header masking
└── SPEC.md          # Build spec: layout, palette, behaviours, checklist
```

## Getting started

Requirements: Node.js ≥ 18, MongoDB ≥ 6 (local `mongod` or MongoDB Atlas).

### 1. Configure environment

Each app reads a `.env` file. The templates ship as `env.example` (the dot
version is blocked in the authoring sandbox — rename them by hand):

```bash
cd server && copy env.example .env      # Windows (cp on macOS/Linux)
cd ../client && copy env.example .env
```

Server `.env` keys: `PORT` (5000), `MONGO_URI`, `JWT_SECRET` (change it!),
`CORS_ORIGIN` (http://localhost:5173), `NODE_ENV`.
Client `.env` key: `VITE_API_URL` (http://localhost:5000/api).

### 2. Install & run

```bash
cd server && npm install && npm start     # API on :5000
cd client && npm install && npm run dev   # UI on :5173
```

Open http://localhost:5173, register an account, start sending requests.

### 3. Tests

```bash
cd server
npm test                 # unit + API tests (in-memory MongoDB, axios mocked)
npx jest tests/urlGuard.test.js   # SSRF guard only (no downloads needed)
```

## API overview

All routes are under `/api`. Authenticated routes need
`Authorization: Bearer <token>`. Responses are always
`{ success, data }` or `{ success:false, error:{ code, message, details? } }`.

| Method | Path | Purpose |
|--------|------|---------|
| POST | /api/auth/register | Create account → `{user, token}` |
| POST | /api/auth/login | Login → `{user, token}` |
| GET  | /api/auth/me | Current user |
| POST | /api/execute | Run a request server-side |
| GET  | /api/collections | List collections |
| POST | /api/collections | Create collection |
| PUT  | /api/collections/:id | Rename |
| DELETE | /api/collections/:id | Delete (+ its saved requests) |
| GET  | /api/collections/:id/requests | Saved requests in a collection |
| POST | /api/collections/:id/requests | Save a request |
| PUT  | /api/requests/:id | Update a saved request |
| DELETE | /api/requests/:id | Delete a saved request |
| GET  | /api/history | Page/search/filter history |
| GET  | /api/history/:id | One record (with body) |
| POST | /api/history/:id/replay | Re-execute a past request |
| DELETE | /api/history/:id | Delete one record |
| DELETE | /api/history | Clear all (needs `X-Confirm: yes`) |
| GET  | /api/health | Liveness + DB status |

## Security notes

- **SSRF guard** (`server/src/services/urlGuard.js`): only `http(s)`, no
  embedded credentials, DNS resolved and checked against loopback /
  private / link-local / unique-local / carrier-NAT / multicast ranges,
  every redirect hop re-checked, and the address re-verified at TCP
  connect time via a custom agent `lookup` (defeats DNS rebinding).
- Responses capped at **1 MB** (`truncated` flag), 10 s default / 30 s max
  timeout; bodies ≤ 100 KB of JSON.
- Sensitive headers (`Authorization`, `Cookie`, `X-Api-Key`, …) are masked
  before history is stored; `Set-Cookie` never leaves the executor.
- Rate limits: 100 auth attempts / 15 min / IP, 60 executions / min / user.
- helmet, strict CORS allowlist, JSON body limit, JWT 1 h expiry, bcrypt 12.

## Deployment notes

- `cd client && npm run build` → static `dist/` for any static host; point
  `VITE_API_URL` at the deployed API at build time.
- Run `server/` on any Node host (Render, Railway, a VPS…). Set a strong
  `JWT_SECRET`, restrict `CORS_ORIGIN`, and run behind TLS.
- History growth is unbounded by design of this milestone; add a TTL index or
  scheduled cleanup before production scale.
