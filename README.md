# ReqFlow

API management and testing platform (Postman-style) built with the MERN stack.
Requests are executed **on the server** behind an SSRF guard, so the backend can
never be coaxed into reaching internal addresses. JWT auth, collections, saved
requests and a searchable, replayable request history.

> **Live demo:** <https://armstrong-chips-railway-lucas.trycloudflare.com>
> (temporary — a Cloudflare quick tunnel to my machine, so it only works while
> my PC is on and the tunnel window is open, and the address changes on the next
> run). API health check: `/api/health`. For a permanent URL see
> [Deployment](#deployment).

## Features

- **Accounts** — register/login with JWT sessions (1 h expiry), bcrypt-hashed
  passwords, rate-limited auth endpoints.
- **Request builder** — GET, POST, PUT and DELETE, URL, query params, headers, JSON
  body; executed server-side with a live response viewer (status, time,
  size, headers, pretty JSON body).
- **SSRF-protected executor** — the server refuses loopback/private/link-local
  targets, re-checks every redirect hop and re-verifies the IP at TCP connect
  (DNS-rebinding safe).
- **Collections & saved requests** — organise requests into collections,
  rename, edit and delete.
- **History** — every execution is recorded (sensitive headers masked),
  searchable and filterable, one-click **replay**, delete single or all.
- **Tests** — Jest + Supertest API tests and urlGuard unit tests run against
  an in-memory MongoDB (no external services needed).

## Stack

| Layer    | Tech |
|----------|------|
| Frontend | React 18 + Vite 5, plain CSS (dark developer theme) |
| Backend  | Node.js, Express 4 |
| Database | MongoDB via Mongoose 8 |
| Auth     | JWT (1 h expiry), bcrypt cost 12 |
| Tests    | Jest + Supertest + mongodb-memory-server |

## How it works

### What happens when you press **Send**

This is the full path of one request — the single most important flow to
understand in this project:

```
React UI ──HTTP──▶ Express API ──SSRF guard──▶ target server
   ▲                    │                          │
   └── JSON response ◀──┴──── history record ◀─────┘
```

1. **UI → API.** The Request Builder collects method, URL, query params,
   headers and JSON body, then the axios service sends
   `POST /api/execute` with the JWT in the `Authorization` header.
2. **Gatekeeping middleware.** Auth middleware verifies the JWT and attaches
   `req.user`; the rate limiter allows 60 executions/min/user; the validator
   checks method, URL length, header count and body size *before* any
   outbound call is made.
3. **SSRF guard (`services/urlGuard.js`).** The URL is parsed and only
   `http(s)` with no embedded credentials is accepted. The hostname is
   DNS-resolved and **every** returned IP is checked against loopback,
   private, link-local, unique-local, carrier-NAT and multicast ranges.
   Redirects are followed manually (max 5) and each hop is re-checked; at
   TCP-connect time the IP is verified once more, which defeats DNS
   rebinding.
4. **Executor (`services/executeRequest.js`).** Axios sends the real request
   with a 10 s default / 30 s max timeout; the response body is capped at
   1 MB (a `truncated` flag marks cut-off bodies).
5. **History.** The execution is saved (sensitive headers like
   `Authorization` masked first), so it can be searched and replayed later.
6. **Response → UI.** The API replies with status, duration, size, headers
   and body; the Response Viewer renders them with a status colour badge.

### How login works

Register hashes the password with bcrypt (cost 12) — the plain password is
never stored. Login compares the hash and returns a JWT (HS256, 1 h expiry).
The client keeps the token in `localStorage`; an axios interceptor attaches
it to every call, and any `401` sends the user back to the login page. The
`passwordHash` field has `select: false` and is deleted from every serialised
user object, so it can never leak through the API by accident.

### Code layers (request path through the backend)

| Layer | Folder | Responsibility — in one line |
|-------|--------|------------------------------|
| Routes | `server/src/routes/` | Map URLs to a controller; nothing else |
| Middleware | `server/src/middleware/` | auth (JWT), rateLimit, validate, errorHandler |
| Controllers | `server/src/controllers/` | Read input → call services → shape the JSON reply |
| Services | `server/src/services/` | Pure logic: `urlGuard` (SSRF), `executeRequest` |
| Models | `server/src/models/` | Mongoose schemas + validation (the database shape) |
| Utils | `server/src/utils/` | `ApiError`, header masking helpers |

Each layer only talks to the one below it, which is what makes the API easy
to test: tests hit the routes with Supertest and the logic runs unchanged.

## Database design

Four MongoDB collections (one Mongoose model each). Relationships:

```
User 1 ──── * Collection 1 ──── * Request      (saved requests)
User 1 ──── * History                          (every executed request)
```

Every document also carries MongoDB's `_id` plus `createdAt` / `updatedAt`
timestamps (History keeps only `createdAt`), so they are not repeated below.

### `users`

| Column | Type | Rules | Meaning |
|--------|------|-------|---------|
| `name` | String | required, 2–60 chars, trimmed | Display name |
| `email` | String | required, **unique**, lowercased, format-checked | Login identity |
| `passwordHash` | String | required, `select: false` | bcrypt (cost 12) hash; never returned by the API |

**Indexes:** `email` (unique).

### `collections`

| Column | Type | Rules | Meaning |
|--------|------|-------|---------|
| `name` | String | required, 1–80 chars | Collection name, unique **per user** |
| `owner` | ObjectId | required → `users` | Who created it (all queries are scoped by this) |
| `description` | String | ≤ 300 chars, default `""` | Optional note |

**Indexes:** `{ owner, name }` (unique) — a user can't have two collections
with the same name; `owner` for listing.

### `requests` (saved requests inside a collection)

| Column | Type | Rules | Meaning |
|--------|------|-------|---------|
| `collection` | ObjectId | required → `collections` | Where the request is saved |
| `owner` | ObjectId | required → `users` | Ownership check without joins |
| `name` | String | required, ≤ 120 chars | Request label shown in the sidebar |
| `method` | String | enum `GET / POST / PUT / DELETE` | HTTP verb |
| `url` | String | required, ≤ 2048 chars | Target URL |
| `headers` | Map\<String\> | ≤ 30 entries, key ≤ 100, value ≤ 500 chars | Custom request headers |
| `body` | Mixed | JSON only, ≤ 100 KB (controller-enforced) | Request body |

### `history` (one record per executed request)

| Column | Type | Rules | Meaning |
|--------|------|-------|---------|
| `owner` | ObjectId | required → `users` | Record belongs to the sender |
| `method`, `url` | String | required | What was requested (enough to replay it) |
| `requestHeaders` | Map\<String\> | sensitive headers **masked before saving** | Snapshot of the request |
| `requestBody` | Mixed | nullable | Snapshot of the body |
| `status` | Number | `0` = network error / timeout | HTTP status returned |
| `durationMs` | Number | | How long the call took |
| `sizeBytes` | Number | | Response size |
| `responseBody` | Mixed | stored up to 1 MB | Response body for replay/view |
| `truncated` | Boolean | default `false` | Body was longer than 1 MB |
| `error` | String | default `""` | Error text when the call failed |

**Indexes:** `{ owner, createdAt ↓ }` (history list order),
`{ owner, method }` (method filter).

Every read and write is filtered by `owner`, so one user can never see or
delete another user's data even by guessing IDs.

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
│       ├── utils/        # ApiError, header masking
│       ├── app.js        # Express app (middleware + routes, exportable for tests)
│       └── server.js     # bootstrap: connects DB, starts listening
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

## Deployment

A straightforward option is **Render** for both the frontend and API, with
**MongoDB Atlas** for the database. The repository includes a Render
Blueprint (`render.yaml`) that creates both services and wires their URLs
together. You do not have a public URL until these deployment steps are
complete.

### 1. Create a MongoDB Atlas database

Create a cluster and a dedicated database user, then copy the connection
string. Use a unique strong password and never put the connection string in
the repository. Configure Atlas Network Access to allow the API host; if the
host does not provide fixed outbound IPs, use a network rule that supports its
egress and protect the database with that dedicated credential.

### 2. Deploy on Render

1. Push this repository, including `render.yaml`, to GitHub.
2. In Render, choose **New → Blueprint** and connect this GitHub repository.
3. When prompted, enter the Atlas connection string for `MONGO_URI` in
   Render's dashboard. The Blueprint generates a production `JWT_SECRET` and
   automatically connects the frontend and API URLs.
4. Apply the Blueprint and wait for both services to finish deploying.

The Blueprint creates an API web service from `server/` and a static site
from `client/`, builds the Vite app with the API URL, and adds a rewrite for
React Router. Check the API URL at `/api/health`; it should report the database
as up. The frontend's `onrender.com` address is the public URL to share.

### 3. Temporary public link (no hosting account needed)

For a demo or an assessor who just needs to click a link now, `site-tunnel.bat`
runs the whole site locally in production mode and publishes it through a
Cloudflare **quick tunnel**, printing a temporary `https://<random>.trycloudflare.com`
address:

```bash
site-tunnel.bat                  # double-click it, or run it in a terminal
site-tunnel.bat -Protocol http2  # if the tunnel keeps dropping on your network
site-tunnel.bat -SkipBuild       # reuse client\dist instead of rebuilding
site-tunnel.bat -NoTunnel        # production site locally only, no public link
```

What it does: builds the React app with `VITE_API_URL=/api` so the frontend and
API share one origin, starts `server/src/server.js` with `SERVE_CLIENT=1` (the
API then also serves `client\dist`, including React Router deep links), opens
the tunnel and checks both `/` and `/api/health` through the public link before
printing it.

Limits of this route: the URL is random and dies when the tunnel window is
closed, and the site is only reachable while your PC is up. It is fine for a
live demo, not for a permanent submission URL — use Render for that. Anyone
holding the link can reach the site, so share it only with your assessor and
close the window when the demo ends.

### 4. Public URL in this README

Done for the temporary tunnel link: the live demo address at the top of this
README is the frontend URL from step 3, so an assessor can click straight
through to the site. The API URL is only for the frontend configuration — share
the frontend URL with visitors. Replace it with the `onrender.com` address from
step 2 once the permanent deployment is up, since the tunnel address stops
working as soon as the tunnel window is closed.

### 5-minute review walkthrough

A suggested order if you want to try everything quickly (any public test API
works as a target, e.g. `https://jsonplaceholder.typicode.com`):

1. **Register** an account → you land in the workspace, JWT stored, name in
   the header.
2. **Send a GET** to `https://jsonplaceholder.typicode.com/todos/1` →
   200 badge with status, time, size; tabs for body and headers.
3. **Send a POST** with a small JSON body → 201 Created; the request now
   exists in history automatically.
4. Try `http://127.0.0.1/` as the URL → the SSRF guard rejects it with a
   clear `SSRF_BLOCKED` error (the point of the design).
5. **Save** the working request into a new collection from the response
   panel; rename/delete the collection in the sidebar.
6. Open **History** → search by URL text, filter by method, click **Replay**
   on any row, then delete one record or clear all (type-to-confirm).

### Screenshots

**GET request — 200 OK through the server-side executor**

![GET request returning 200 OK with JSON response](docs/screenshots/get-request-200.png)

**POST request — 201 Created with a JSON body sent from the body editor**

![POST request returning 201 Created with the created resource](docs/screenshots/post-request-201.png)

**Response headers tab — raw headers returned by the target server**

![Response headers for the 201 Created response](docs/screenshots/post-response-headers.png)

**History — every executed request is stored and can be replayed or deleted**

![History panel listing GET requests with 200 status badges](docs/screenshots/history-panel.png)

## Known limitations

- History growth has no automatic cleanup yet (documented above).
- Body editor supports JSON only (no form-data / raw XML).
- No password reset / e-mail verification — out of scope for this milestone.
- Response bodies are capped at 1 MB and requests at 30 s by design.
- On Render's free web-service plan, the API may sleep after inactivity and
   take a little longer to respond to the first request.

## AI-assisted development (CodeZero)

Development was done in VS Code with the **CodeZero** extension (Frigga Labs)
assisting with understanding, generation, refactoring and testing, alongside
other AI coding assistants. Every AI suggestion was reviewed and independently
verified (running tests, checking responses, reading docs). The layer map
above (routes → controllers → services → models) was cross-checked with a
CodeZero repo exploration on 2026-12-21 and matched this structure exactly.
Activities are logged in
[docs/CODE0-ACTIVITIES.md](docs/CODE0-ACTIVITIES.md) — one entry per activity
in Section 24 of the project documentation.

## Deployment notes

- Keep production secrets in the hosting provider's environment settings;
   never commit `.env` files or paste secrets into this README.
- A Cloudflare quick tunnel (`site-tunnel.bat`) can temporarily expose the whole
   site for a demo, but its URL is random, lasts only while the window is open,
   and it is not a production deployment.
- The live demo URL in the banner at the top was generated by `site-tunnel.bat`
   on 2026-12-22 and is only valid while that tunnel is running.
- `cloudflared-tunnel.bat` is the older script: it tunnels the API only
   (`:5000`), so it gives you an API URL, not a browsable site. Use
   `site-tunnel.bat` for the site.
- History growth is unbounded by design of this milestone; add a TTL index or
   scheduled cleanup before production scale.
