# ReqFlow — Build Spec

Derived from "ReqFlow Project Documentation and Implementation Plan.pdf". This is the build checklist; the PDF remains the reference document.

## 1. Overview and users
- **Product:** ReqFlow — API Management and Testing Platform (MERN).
- **Users:** developers who send, save and replay HTTP API requests.
- **Core parts:** request builder, response viewer, collections, history log, JWT auth.
- **Repo layout:** `client/` (React + Vite), `server/` (Express + Mongoose), `docs/`, per PDF Appendix A.2.

## 2. Screens and layout
- **Login / Register:** centered card, inline field errors, switch link.
- **Workspace:** top bar (logo, user, logout) · left sidebar (collections panel) · main column = request builder on top, response viewer below · history opens as a right drawer.
- Desktop ≥1200px: sidebar 280px + flexible main. Tablet 768px: sidebar collapsible. Phone <600px: everything stacked, full-width controls (NFR-06, TC-20).

## 3. Colours (max 5 main)
| Token | Hex | Use |
|---|---|---|
| `--bg` | #0d1117 | app background (dark, developer-tool look) |
| `--surface` | #161b22 | cards, panels, inputs |
| `--border` | #30363d | outlines, dividers |
| `--text` | #e6edf3 | primary text (high contrast on bg) |
| `--accent` | #2f81f7 | primary actions, focus ring |
Status colours (semantic only): 2xx `#3fb950` green, 4xx `#d29922` amber, 5xx `#f85149` red, muted `#8b949e`.

## 4. Typography
- Heading/UI font: system UI stack (`Segoe UI`, `Inter`, sans).
- Data font (URL, JSON, headers, code): `ui-monospace, "Cascadia Code", Consolas, monospace`.
- Scale: body 0.875rem–1rem, labels 0.75rem uppercase, h1 1.5rem, h2 1.125rem. Line-height 1.5.

## 5. Components and states
- `RequestBuilder`: method select (GET/POST/PUT/DELETE), URL input, Headers tab (key/value rows, add/remove, max 30), Body tab (JSON textarea), Send button. Disabled + spinner while running; Ctrl+Enter sends; error line for invalid JSON before send.
- `ResponseViewer`: status badge (green/amber/red), time ms, size, Tabs Body/Headers; error panel for TIMEOUT/NETWORK/INVALID codes; empty state "Send a request to see the result".
- `CollectionsPanel`: list, create form, inline rename, delete with confirm, expandable requests; empty state with next step.
- `HistoryPanel`: search box, method filter, rows (method, url, status, time), view/replay/delete per row, clear-all needs confirm.
- Auth pages: labels on every input, inline errors, visible focus outline.

## 6. Behaviour and data
- Backend endpoints exactly per PDF §18 (`/api/health`, auth register/login/me, `/api/execute`, collections CRUD, saved-request PUT/DELETE, history list/view/replay/delete/clear).
- One error shape: `{ success:false, error:{ code, message, details } }` with codes from §20.
- JWT 1 h, bcrypt cost 12, identical login error for wrong email/password.
- SSRF URL guard (§19.2): http/https only, no embedded credentials, DNS resolve + block loopback/private/link-local/unique-local, ≤3 redirects re-guarded, connection-time lookup re-check, 10 s default / 30 s max timeout, 1 MB response cap (`truncated:true`), 100 KB saved-body cap.
- Rate limits: auth 100/15 min/IP; execute 60/min/user.
- History masks Authorization/Cookie headers; owner+date index; paging (`page`,`limit`) + `method` + `search`.
- Frontend: token in localStorage + AuthContext; axios instance with JWT interceptor; 401 → back to login.

## 7. Edge cases
- Collection rename must not touch its requests (reference, not embed).
- Deleting a collection cascades to its saved requests; deleting other users' data → 403.
- Non-JSON response body shown as plain text; >1 MB flagged truncated.
- DB down → `/api/health` 503 `{ status, db:"down" }`.
- Clear-all history without confirm header → 400.
- Network/timeout errors still recorded in history (status 0).

## 8. Acceptance checklist
1. `npm run dev` starts server (health 200 when DB up) and client.
2. Register/login/logout works; protected routes 401 without token (TC-12, TC-13).
3. GET/POST/PUT/DELETE execute with headers + JSON body (§18 example works against jsonplaceholder) (TC-01…04).
4. `ftp://x` → 400 INVALID_URL; `http://127.0.0.1` and `169.254.169.254` → 403, no outgoing call (TC-05, TC-06).
5. Bad JSON body → 400 INVALID_JSON; timeout → 408; >1 MB → truncated (TC-07…09).
6. Collections create/rename/delete with cascade; ownership 403 (TC-14, TC-15, TC-16).
7. History recorded on every run, replay creates new entry, delete works (TC-17, TC-18).
8. UI send flow works, dark theme, responsive at 375px (TC-19, TC-20).
9. Unit tests for URL guard pass offline (Jest); API tests with mongodb-memory-server + mocked axios.
10. README run steps correct; `.env.example` files present; no secrets committed.
