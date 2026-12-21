# CodeZero development activities

> **Student: fill each entry in your own words after actually doing it with
> CodeZero in VS Code. Replace every TODO. Do not submit template text.**
> The five activities below match Section 24 of the project documentation.
> Keep a screenshot of each CodeZero answer in `docs/screenshots/` as evidence.

Format per activity: what the task was → what CodeZero produced → how you
independently verified it (test run, manual check, reading docs) → final
outcome.

---

## Activity 1 — Architecture planning (confirm layers and folder plan)

- **Task:** Asked CodeZero to map the repo's folder structure and layers (server + client) and say where routes, services, models and the SSRF guard live.
- **What CodeZero helped with:** Produced a layer table (routes → controllers → services → models + middleware/utils) and named urlGuard.js as the SSRF entry point called before every outbound hop.
- **How I verified it myself:** Compared its table with Section 16 of the project doc and with the actual folders under server/src. All layers matched; only naming differed — CodeZero called the 6th layer "Utility", the doc calls it "Config" (config/env.js, config/db.js).
- **Outcome:** Architecture confirmed as documented; approved architecture note.

## Activity 2 — Backend API (explain the routes and the SSRF URL guard)

- **Task:** Asked CodeZero to find the SSRF guard and explain how it blocks private IPs, redirects and timeouts.
- **What CodeZero helped with:** Line-by-line walkthrough of urlGuard.js: scheme/credential shape checks, DNS resolution with per-IP blocklisting (loopback, RFC1918, link-local, CGNAT, multicast, IPv6 fc00::/7), re-check on every redirect hop, and safeLookup at TCP connect time against DNS rebinding.
- **How I verified it myself:** Opened urlGuard.js and executeRequest.js — all four exported functions exist as described; MAX_TIMEOUT_MS=30000, default 10000, MAX_REDIRECTS=3 all match doc Sections 19.2/19.3. Ran the guard unit tests (25/25 passed). It also correctly noted timeouts are enforced in executeRequest.js, not the guard.
- **Outcome:** Guard behaviour confirmed against the doc; endpoints remain tested and working.

## Activity 3 — MongoDB schemas (the four Mongoose models vs Section 17)

- **Task:** Asked CodeZero to list the Mongoose models with fields, types, required rules and indexes.
- **What CodeZero helped with:** Documented User, Collection, Request and History including the unique {owner, name} collection index and the owner+createdAt history index.
- **How I verified it myself:** Checked each table against Section 17 of the doc and the files in server/src/models. All fields and rules matched. One real limit it surfaced: the method enum is GET/POST/PUT/DELETE only — no PATCH — so the README's "all HTTP methods" claim needs softening.
- **Outcome:** Models confirmed to match Section 17; one documentation inaccuracy caught.

## Activity 4 — React components (builder, viewer, panels vs Section 15)

- **Task:** Asked CodeZero to describe the client screens and which file renders each.
- **What CodeZero helped with:** Mapped Workspace.jsx composing RequestBuilder, ResponseViewer and HistoryPanel inside Layout, plus CollectionsPanel sidebar, KeyValueEditor, and Login/Register pages.
- **How I verified it myself:** Every named file exists in client/src/components and client/src/pages; opened Workspace.jsx and confirmed the component tree matches what it described, and the app screens behave as listed when run.
- **Outcome:** Screen structure confirmed against Section 15.

## Activity 5 — Debugging and testing (test-suite behaviour, failures, fixes)

- **Task:** Asked CodeZero to explain why jest runs with --runInBand --forceExit and what the first-run timeout problem was.
- **What CodeZero helped with:** Explained the in-memory MongoDB binary download exceeding jest's default hook timeout (180000 ms beforeAll), and --forceExit killing the leftover mongod child process.
- **How I verified it myself:** Confirmed the 180000 ms comment in tests/api.test.js and the npm test script flags; matched the explanation to commit "Fix first-run test timeout for in-memory MongoDB; force-exit jest". Caught one mistake in its answer: it claimed parallel workers bind the same port, but MongoMemoryServer uses random free ports — the real reason for --runInBand is avoiding several workers each downloading/starting their own server.
- **Outcome:** Test setup understood and one AI error corrected; full suite green.
