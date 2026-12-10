# Vizo API

Fastify 5 + Zod 4 (`@vizo/shared`) + MongoDB (or an in-memory store) + Socket.IO. Node 22+. ESM.
Contract source of truth: `packages/shared/src/{schemas,api}.ts`. The mobile client is `createHttpApi` (same paths, bodies, query strings, status codes). Every route below is covered by a vitest case in `apps/api/test`.

- Base URL: `https://api.vizo.qa` (local: `http://localhost:3000`). All paths are under `/v1` except `/health`.
- JSON only (`Content-Type: application/json`), request bodies capped at **100 KB**.
- Schema names (`BriefInput`, `Task`, ...) are the Zod schemas exported from `@vizo/shared`.

## Auth

| Who | Token | How to get it | Lifetime |
|---|---|---|---|
| Public | none | | |
| Client (one project) | `Authorization: Bearer <JWT>` | `POST /v1/projects/link` with the 6-char project code | 90 days |
| Omar (admin) | `Authorization: Bearer <JWT>` | `POST /v1/admin/login` (password + TOTP) | 12 hours |

JWTs are HS256 (algorithm pinned on verify), signed with `JWT_SECRET` (>= 32 chars, enforced at boot), `iss=vizo-api`, `exp` required.
Audience separates the two worlds: client tokens `aud=vizo-client` (claims `sub=<projectId>`, `role=client`, `tv=<tokenVersion>`), admin tokens `aud=vizo-admin` (`sub=omar`).
A client token can never open an admin route and vice versa (both give `401`).

**A project token only ever touches its own project.** Every route under `/v1/projects/:id` rejects a path id different from the token's `sub` with `403 forbidden` (the same answer for an unknown id, so ids cannot be probed), and every query is scoped with the token's project id, never the URL's or the body's. Resources of another project (task, message, file ids) are `404`.
Revocation: `DELETE /v1/projects/:id/me` and the admin tools bump the project's `tokenVersion`; old tokens then fail with `401` immediately, and live sockets are dropped.

## Errors

Every non-2xx response is the shared `ErrorBody`: `{ "error": <code>, "message"?: string }`. No stack traces, no internal messages, no echo of input values. Unexpected errors are exactly `500 {"error":"server"}`.

| HTTP | `error` | When |
|---|---|---|
| 400 | `invalid` | body/query/param failed validation, malformed JSON, `__proto__` keys, file checks failed, missing `Idempotency-Key` |
| 401 | `unauthorized` | missing/expired/revoked/foreign token, bad admin credentials |
| 403 | `forbidden` | token is for another project; action not allowed for clients (e.g. approving a task that is not in review) |
| 404 | `not_found` | unknown route/resource; **unknown, malformed and deleted project codes all look identical** |
| 409 | `conflict` | milestone not awaiting feedback; same `Idempotency-Key` still being processed (retry shortly); concurrent edit |
| 413 | `too_large` | body > 100 KB |
| 415 | `invalid` | unsupported content type |
| 429 | `rate_limited` | a limit below was hit (`Retry-After` header set) |
| 5xx | `server` | unexpected; safe to retry |

Global limit: `RATE_LIMIT_MAX` requests/minute/IP (default 300, also applied to unknown paths); `/health` is exempt. Route limits are listed per route. Client IP comes from `X-Forwarded-For` only when `TRUST_PROXY` says so (compose sets one proxy hop).

## Idempotency

Offline retries must never duplicate. Three mechanisms:

1. `POST /v1/briefs` and `POST /v1/projects/:id/requests` require an `Idempotency-Key` header (8-128 chars of `A-Za-z0-9_.:-`). A retry with the same key returns the original response (status 201) and creates nothing. A duplicate arriving while the first is still running gets `409` (retry). Keys live 24 h.
2. `POST /v1/projects/:id/messages` is idempotent by body `clientMsgId` (unique per project; replay returns the stored message, no second broadcast).
3. `POST /v1/projects/:id/files` is idempotent by `key` (re-posting the same upload returns the existing file).

## Uploads (direct to S3/MinIO)

1. `POST /v1/uploads/presign` -> `{ key, url, headers, expiresAt }` (valid 5 min).
2. The app `PUT`s the file to `url` with exactly the returned `headers` (`Content-Type`). The URL is signed over `Content-Type` **and** `Content-Length`, so the storage rejects any upload whose size or type differs from what was requested.
3. The app then references `key` in a brief (`files[]`), a message (`attachments[]`), milestone feedback (`attachments[]`) or `POST /files`. The API verifies each object with a server-side `HEAD`: it must exist, be under the correct prefix, and match the declared `size` and `type`. Anything else is `400 invalid` (one uniform message, so keys cannot be probed).

Allowed types: JPEG, PNG, WebP, PDF, DOC/DOCX, PPT/PPTX. Max 10 MB per file, 3 files per brief/message/feedback. Keys: `briefs/<uuid>/<sanitised-name>` (public) or `projects/<projectId>/<uuid>/<sanitised-name>` (project token). Downloads use short-lived (15 min) signed GET URLs inside `FileItem.url`.

---

## Public routes

### `GET /health`
`200 {"ok":true}` (store reachable) or `503 {"ok":false}`. No auth, no rate limit.

### `POST /v1/briefs`
Headers: `Idempotency-Key` (required). Body: `BriefInput` (`service`, `budget`, `deadline`, `name?`, `details?`, `files[]`, `locale`). `files[]` must be objects uploaded through a `purpose: "brief"` ticket.
`201 BriefReceipt` `{ refCode: "VZ-XXXXXX", createdAt }`. `refCode` is drawn with `crypto.randomInt` (unique index, redrawn on clash).
Side effect: a plain-text alert to Omar by email (Resend, `RESEND_API_KEY` + `ADMIN_EMAIL`) and/or Telegram. A failing channel is logged (channel + status only) and never fails the request.
Limit: 10 / hour / IP.

### `POST /v1/uploads/presign`
Body: `UploadRequest` `{ name, type, size, purpose: "brief" | "project" }`. `200 UploadTicket`.
`purpose: "project"` needs a project token and always lands under that token's project. Limit: 30 / 10 min / IP.

### `POST /v1/projects/link`
Body: `{ code }` (case, spaces and dashes are ignored: `ab 12-cd` = `AB12CD`). `200 LinkResult` `{ token, project }`.
Unknown, malformed and deleted-project codes return the identical `404 not_found`. Limits: 10 / min / IP on the route, 8 failed attempts / 15 min / IP, 10 attempts / 10 min / code (across IPs).

### `POST /v1/devices`
Bearer project token. Body: `DeviceRegistration` `{ token (FCM), projectId, locale, platform: "android" }`; `projectId` must equal the token's project (`403` otherwise). `204`. Upserts by (project, token); keeps the 10 newest devices per project.

---

## Project routes (`/v1/projects/:id/...`, Bearer project token, `:id` = token project)

| Method & path | Body / query | Success | Notes |
|---|---|---|---|
| `GET /overview` | | `200 ProjectOverview` | built with `summarize()` from shared; `project.unread` = `{chat, tasks}` |
| `GET /tasks` | | `200 Task[]` | **only client-visible tasks**; internal tasks, `visibleToClient` and `lastActor` are never sent |
| `POST /requests` | `CreateRequest`; `Idempotency-Key` required | `201 Task` | creates a `pending` request (`isRequest`, assignee omar, label revision); alerts Omar; 20 / hour / IP |
| `POST /tasks/:taskId/actions` | `TaskAction` | `200 Task` | see rules below |
| `POST /milestones/:key/feedback` | `MilestoneFeedback` | `200 Milestone` | `key` is one of the 6 milestone keys |
| `GET /files` | | `200 FileItem[]` | newest first, signed GET urls (15 min) |
| `POST /files` | `AddFile` | `201 FileItem` | `key` must be under `projects/<id>/` and verified; version = 1 + same-name files; 30 / 10 min / IP |
| `GET /messages` | `threadKind?`, `threadId?` (together), `before?` (ISO `createdAt`), `limit?` (1-100, default 50) | `200 Message[]` | newest first; no thread = `#general`; `seenByOther` filled from Omar's read marker |
| `POST /messages` | `SendMessage` | `201 Message` | idempotent by `clientMsgId`; thread parent must exist in this project (a task must be client-visible); `pin.fileId` must be this project's file; mentions = parsed `@omar` + `mentions[]`; 60 / min / IP |
| `POST /messages/:mid/reactions` | `{ emoji }` | `200 Message` | toggles the caller's reaction; exactly one emoji; max 12 distinct per message |
| `POST /messages/:mid/resolve` | `{ resolved: boolean }` | `200 Message` | |
| `POST /read` | `{ threadKind?, threadId? }`; `threadKind: "tasks"` marks the board as seen | `204` | no body = `#general`; emits `seen`; drives `unread` |
| `GET /activity` | `type?`, `before?`, `limit?` (1-100, default 30) | `200 Activity[]` | newest first |
| `GET /prefs` | | `200 NotificationPrefs` | defaults to `DEFAULT_PREFS` |
| `PUT /prefs` | `NotificationPrefs` (+ valid `HH:mm`) | `200 NotificationPrefs` | |
| `DELETE /me` | | `204` | privacy: flags the project for deletion (`deletionRequestedAt`), bumps `tokenVersion` (token dead), deletes devices, disconnects sockets, writes an audit activity (`request_created`, `meta.kind = "deletion"`), alerts Omar. The code can no longer be linked. Purging is manual (see infra README) |

### Task actions (`TaskAction`)

| Action | Allowed when | Effect |
|---|---|---|
| `approve` | task is `client_review` and not a request | -> `done` (compare-and-set: concurrent double taps apply once); activity `task_completed`; alert to Omar |
| `changes` `{ note }` | task is `client_review` and not a request | -> `in_progress`; the note is posted in the task thread; activity `task_moved`; alert to Omar |
| `toggle_check` `{ checklistId, done }` | the checklist item is assigned to `client` and the task is not `done` | flips the item |

Everything else is `403 forbidden` (or `400` for an unknown action / extra moves; unknown fields are stripped, never honoured). Unknown or internal tasks are `404`.

### Milestone feedback
`approve`: milestone must be `current`; it becomes `done` (`approvedAt`, optional `rating` 1-5), the next `upcoming` milestone becomes `current`, approving the last one marks the project `delivered`; activity `milestone_approved`. `changes` (needs `note`): milestone stays current; activity `milestone_changes`. A note/attachments are also posted in the `milestone:<key>` thread. Not current -> `409`. Alert to Omar for both.

---

## Admin routes (`/v1/admin/...`)

`POST /v1/admin/login` is public; everything else needs `Authorization: Bearer <admin JWT>`.

### `POST /v1/admin/login`
Body `{ password, totp }`. `200 { token, expiresAt }`. Password is verified against `ADMIN_PASSWORD_HASH` (scrypt, `scrypt:N:r:p:salt:hash`, constant-time), `totp` is a 6-digit code from `ADMIN_TOTP_SECRET` (+-30 s, **each code works once**). Both are always checked and every failure is the same `401 {"error":"unauthorized","message":"invalid credentials"}`; a wrong password does not burn the code. Not configured = always 401. Limit: **5 attempts / 15 min / IP**.

### Briefs
| | |
|---|---|
| `GET /briefs?status&before&limit` | newest first; `status` in `new|contacted|won|lost|archived`; limit 1-100 (default 30) |
| `PATCH /briefs/:id` `{ status?, note? }` | `note: null` clears; note <= 2000 chars; `404` if unknown |

### Projects
| | |
|---|---|
| `POST /projects` `{ title, clientName, kind, locale?, briefId? }` | `201`; unique 6-char `code` (`makeCode` + `crypto.randomInt`, redrawn on unique-index clash); milestones `current, upcoming...`; starter tasks from the `website` / `video` / `presentation` template (EN or AR titles by `locale`; one internal "deposit invoice" task is hidden from the client); `briefId` marks that brief `won` |
| `GET /projects` | all projects (newest first) with derived `percentDone` / `unread` and `deletionRequestedAt` |
| `GET /projects/:id` | `{ project, tasks (ALL, incl. internal, each with visibleToClient), files }` |
| `PATCH /projects/:id` `{ title?, clientName?, status? }` | status `active|paused|delivered`; optimistic concurrency (`409` on a race) |
| `PATCH /projects/:id/milestones/:key` `{ status?, dueDate? }` | `dueDate: null` clears; only one milestone is ever `current`; last milestone `done` = project `delivered` |

### Tasks (Omar's board)
| | |
|---|---|
| `POST /projects/:id/tasks` | `201`; fields: `title` (required), `description`, `priority`, `labels`, `assignee`, `dueDate`, `milestoneKey`, `checklist[{id?,text,done,assignee}]`, `blockedReason`, `status`, `visibleToClient` (default true). Emits `task:update` (visible tasks only); pushes the client when assigned to them |
| `PATCH /projects/:id/tasks/:taskId` | any of the fields above plus `requestState`, `declineReason` (required when declining); `null` clears optional fields. Triaging a request logs `request_triaged` and pushes the client; assigning to the client pushes |
| `DELETE /projects/:id/tasks/:taskId` | `204` |
| `POST /projects/:id/tasks/:taskId/move` `{ status, order? }` | logs `task_moved` / `task_completed`, emits `task:update` + `activity:new`, pushes the client (moving to `client_review` is an important "ready for your review" push). Internal tasks are silent |
| `POST /projects/:id/tasks/reorder` `{ ids[] }` | `204`; new top-to-bottom order of those tasks; unknown/duplicate ids `400`; not a "change" for unread badges |

### Messages, files, push
| | |
|---|---|
| `GET /projects/:id/messages` | same query as the client route |
| `POST /projects/:id/messages` | body = `SendMessage` + `pinned?`; posts as Omar (idempotent by `clientMsgId`), broadcasts `message:new`, pushes the client (important only for `@client` mentions or replies in a thread the client took part in) |
| `POST /projects/:id/read` `{ threadKind?, threadId? }` | Omar opened a thread: drives the client's `seenByOther` + `seen` event |
| `POST /projects/:id/uploads/presign` | like the public presign, key under `projects/<id>/` |
| `POST /projects/:id/files` | `AddFile`; registers a **deliverable** (`uploadedBy: omar`, `kind: deliverable`), activity `file_uploaded`, push |
| `POST /projects/:id/notify` `{ text (<=120), link: tasks|chat|files }` | manual push; returns `{ sent, queued, skipped? }` (`skipped`: `prefs`, `no_devices`, `project`) |

---

## Realtime (Socket.IO)

Same host/port, default path `/socket.io`. Types: `ServerEvents` / `ClientEvents` in `@vizo/shared`.

- **Handshake**: `io(url, { auth: { token } })` with a project token. Omar's panel: `auth: { token: <admin token>, projectId }`. Anything else (missing, malformed, expired, revoked, unknown project) fails with `connect_error` message `unauthorized`.
- **Rooms**: the server joins the socket to `project:<id>` of the project its token names; there is no way to join another room. Sockets are closed when their token expires, and all of a project's sockets are closed on `DELETE /me`.
- **Server -> client**: `message:new` (`Message`), `message:update` (`Message`: reactions, resolve), `task:update` (`Task`, client-visible tasks only), `activity:new` (`Activity`), `typing` (`{ role, threadKey, on }`, relayed to the *other* sockets of the room; `role` comes from the token), `seen` (`{ threadKey, upTo }`).
- **Client -> server**: `typing` `{ threadKey, on }` (validated; malformed or > 20 per 10 s per socket is dropped silently). `threadKey` is `general` or `<kind>:<id>`.
- Payloads are the same shapes as the REST responses, so the app can patch its query caches directly.

## Push notifications (FCM)

`firebase-admin` is initialised lazily from `FCM_SERVICE_ACCOUNT_JSON` (base64). Absent = log-only (counts and kinds, never tokens or text). Per project the server honours `NotificationPrefs`:

- `level`: `all` | `mentions` (only *important* events: `@client` mentions, tasks assigned to the client, review requests, request triage, replies in a thread the client joined, digest) | `none`; `digest: false` drops the weekly digest.
- Quiet hours (`from`-`to`, Asia/Qatar, may wrap midnight): pushes are held and released as one bundle when the window ends.
- Bursts: the first push goes out immediately; anything else for the same project within 60 s is held and sent as one `Omar posted N updates in <project>` push (digests and manual nudges are never held).
- Dead tokens (`UNREGISTERED` / invalid) are deleted after each send.
- Titles <= 65 and bodies <= 120 characters, EN or AR per device `locale`. A message body is never sent in full.

FCM `data` (strings only): `{ link, projectId, kind }`. `link` shapes (the app maps them to its screens; make `projectId` the active project first):

`/project/<id>/task/<taskId>` · `/project/<id>/chat` · `/project/<id>/thread/<kind>/<threadId>` · `/project/<id>/file/<fileId>` · `/project/<id>/tasks` · `/project/<id>/files` · `/project/<id>/activity` (bundles and digests).
`kind`: `message | task_assigned | task_review | task_update | file | request | digest | manual | bundle`.

## Background jobs (`src/worker.ts`, or inline when there is no Mongo)

A 15 s poll loop: sends due/bundled/quiet-hours-deferred pushes, and on **Thursdays from 17:00 Asia/Qatar** writes one `digest` activity per active project (done in the last 7 days, coming up, needs the client) and pushes it, exactly once per week (a lock in the idempotency collection). Projects with `digest: false`, paused/delivered or pending-deletion projects are skipped.

## CLI

`pnpm --filter @vizo/api cli <command>` (in Docker: `docker compose exec api node dist/cli.js <command>`):
`hash-password` (hidden prompt -> `ADMIN_PASSWORD_HASH=...`), `totp-secret` (`ADMIN_TOTP_SECRET` + `otpauth://` URI), `create-project --title T --client NAME --kind website|video|presentation [--locale en|ar]`, `list-projects`, `seed-demo` (demo project, code `BAKE24`). Everything except the first two needs `MONGO_URL`.

## Local development

```bash
# PowerShell: $env:JWT_SECRET = node -p "require('crypto').randomBytes(48).toString('base64')"
JWT_SECRET="$(node -p "require('crypto').randomBytes(48).toString('base64')")" SEED_DEMO=1 pnpm --filter @vizo/api dev
```
Starts on `http://localhost:3000` with the in-memory store, a fake bucket, log-only push and the demo project (code `BAKE24`). Point the app at it with `EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:3000`. The fake bucket hands out non-routable upload URLs, so real file uploads need MinIO (`S3_*` set); everything else works. Tests: `pnpm --filter @vizo/api test` (add `MONGO_URL=mongodb://...` to run the store contract suite against a real Mongo too).

## Data

Mongo collections: `projects` (unique `code`), `briefs` (unique `refCode`), `tasks` (`{projectId,status,order}`), `messages` (`{projectId,threadKey,createdAt}`, unique `{projectId,clientMsgId}`), `activity` (`{projectId,createdAt}`), `files`, `devices`, `reads`, `pushes`, `idem` (TTL index; idempotency keys and job locks). Without `MONGO_URL` an in-memory store with the same contract is used (dev/tests; refused in production). `SEED_DEMO=1` seeds the demo project (code `BAKE24`) at boot.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `JWT_SECRET` | **required, >= 32 chars** | HS256 signing key (server only; the worker/CLI do not need it) |
| `NODE_ENV` | `development` | `production` requires Mongo and S3 |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | |
| `LOG_LEVEL` | `info` | `silent` in tests. Logs never contain tokens, bodies or passwords (headers are not logged; Authorization/Idempotency-Key are redacted anyway) |
| `TRUST_PROXY` | `false` | `true`, a hop count (`1` = one proxy), or a comma-separated list of proxy IPs/CIDRs |
| `RATE_LIMIT_MAX` | `300` | global requests/minute/IP |
| `ADMIN_ORIGIN` | unset | the only CORS / Socket.IO origin; unset = no browser access |
| `ADMIN_PASSWORD_HASH` | unset | from `cli hash-password` |
| `ADMIN_TOTP_SECRET` | unset | from `cli totp-secret` |
| `MONGO_URL` / `MONGO_DB` | unset / `vizo` | unset = in-memory store |
| `SEED_DEMO` | `false` | seed the demo project |
| `WORKER_INLINE` | `true` only without Mongo | run the job loop inside the API process |
| `S3_ENDPOINT` | unset | public endpoint presigned URLs are signed for (e.g. `https://files.vizo.qa`) |
| `S3_INTERNAL_ENDPOINT` | = `S3_ENDPOINT` | endpoint for the API's own `HEAD` calls (`http://minio:9000` in Docker) |
| `S3_REGION` / `S3_BUCKET` | `us-east-1` / `vizo` | |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | unset | all three S3 vars unset = in-memory fake bucket (refused in production) |
| `RESEND_API_KEY` / `MAIL_FROM` / `ADMIN_EMAIL` | unset / `Vizo <onboarding@resend.dev>` / unset | new-brief and client-activity alert email |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | unset | optional second alert channel |
| `FCM_SERVICE_ACCOUNT_JSON` | unset | base64 of the Firebase service-account JSON; unset = push is log-only |

Invalid configuration fails at boot with the variable names and rules, never their values.

## Known limits (deliberate, with the upgrade path)

- Rate-limit counters, TOTP replay memory and push bundling state are in process memory: correct for one API instance (the plan's single VM). Several instances need a shared store (Redis) for these, and message `createdAt` cursors need a ULID instead of the per-process monotonic clock.
- Socket.IO handshakes are not covered by the HTTP rate limiter (verifying a token is one HMAC; put fail2ban/Caddy limits in front if it is ever abused). There is no realtime event for a task being deleted or hidden: the app drops it on its next refresh.
- The job loop assumes one worker instance (the weekly digest is already locked; the flush is not).
- The Mongo implementation is exercised by the same contract suite as the in-memory one (`MONGO_URL=... pnpm --filter @vizo/api test`) but has not been run in CI here (no Mongo on the dev machine).
