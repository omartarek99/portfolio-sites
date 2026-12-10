# Vizo Android App — Product & Technical Plan

> Owner: Omar Tarek · Studio: Vizo (websites, web apps, videos, presentations) · Market: Qatar, EN + AR
> Website: https://portfolio-site-ten-tau-45.vercel.app/
> Status: plan v1 (Dec 2026). Priorities: **user experience first, performance second, solo-dev speed third.**

---

## 1. Why build an app at all? (Read this first)

People who are only shopping won't install an app from a one-person studio that has no public portfolio or prices yet. The website plus WhatsApp already covers discovery and first contact.

**The app earns its place after the first conversation.** That's when a client needs project status, files, feedback and approvals in one place instead of a long WhatsApp thread.

**Core purpose: a client portal with built-in lead capture.**
- *Prospects* get a fast native brief form (under 60 s). The brief is saved on the server, so leads are never lost (today the website form only opens WhatsApp).
- *Active clients* track their project, exchange files, approve milestones and get push notifications.
- *Getting installs:* "Download the Vizo app to follow your project". Use a QR code on the website, in proposals and in the WhatsApp welcome message.

### Scope

| MVP (v1) | v2 |
|---|---|
| EN/AR onboarding, light/dark/system theme | Email magic-link accounts (v1 links projects with a code) |
| 4-step native brief form with up to 3 files, saved to the backend and also offered to WhatsApp | In-app chat in place of WhatsApp |
| Project tracker opened with a **6-character project code** or deep link | Comments pinned on designs and on video timestamps |
| Milestone timeline, file exchange, Approve / Request changes | Quotes, invoices and online payment |
| **Task board (Jira-style):** the client sees every task, its status and progress; can add requests | Sprints, time tracking, burndown chart, custom workflows |
| **Feedback threads (Slack-style):** per-project channel plus threads on every task and deliverable, with reactions, @mentions and attachments | Voice notes, huddles/calls, message search across projects |
| **Activity feed:** "what's done so far" timeline plus a weekly progress digest | Client satisfaction survey (CSAT) per milestone |
| Push notifications (status change, new file, reply) | Portfolio case studies (once real work exists) |
| Services, About, Contact (WhatsApp, email, call) | Referrals, Play In-App Review, home-screen progress widget |
| Honest portfolio empty state | |
| Admin panel for Omar (web) to manage briefs and projects | |

---

## 2. Users

**Fatima, 34, Doha boutique owner.** Arabic first, uses only her phone. Wants a website or promo video for Instagram.
- Find out quickly whether Vizo fits her budget.
- Send her logo and photos without using email.
- Know what's happening without having to chase.

**Daniel, 28, startup PM or SME marketing lead.** English, uses desktop and mobile. Needs a pitch deck or explainer video on a deadline.
- Submit a clear brief in under a minute.
- Review drafts and approve them on the go.
- Get one place to download all the final files.

---

## 3. Information architecture

**Bottom navigation (4 tabs, mirrored in RTL):** Home · Services · Projects · Contact. Settings opens from the gear icon in the top bar. The brief form is a modal flow you can open from anywhere.

| Screen | Content |
|---|---|
| **Home** | Hero "Your brand, built beautifully"; main button **Start a brief**; "meet Vizo" terminal card with tappable command chips; teaser of the 4 services; portfolio strip or its empty state; a short "Why Vizo" (owner-built, bilingual, fast turnaround) |
| **Services** | Cards for Website, Web app, Explainer video and Presentation. Each detail screen shows what's included, typical timeline, process steps, a "Price on brief" note and **Start a brief** with that service pre-selected |
| **Projects** | **Without a project:** "Enter project code" and "Start a brief", with a short explainer. **With a project:** a header with name, status chip, progress ring and unread badge, then 5 top tabs (swipeable, mirrored in RTL): **Overview** (milestone timeline Brief → Discovery → Design/Script → Build/Production → Review → Delivered, "done so far" summary, next up), **Tasks** (Jira-style board/list, §4.5), **Chat** (Slack-style project channel and threads, §4.6), **Files** (deliverables from Omar, uploads from the client), **Activity** (everything that happened, newest first) |
| **Contact** | Large WhatsApp, email and call buttons; typical reply time; working hours in Qatar time; link to About |
| **Settings** | Language, theme (system/light/dark), notification toggles, digits (Western or Arabic-Indic), privacy and data deletion, app version |

---

## 4. Key flows

### 4.1 First launch (about 10 s)
1. Native splash screen: the Vizo logo with a short cursor blink.
2. Language picker showing **English** and **العربية**, pre-selected from the device language. The layout direction switches immediately.
3. One value screen, which can be skipped: "Start a project · Track it · Get notified".
4. Land on Home. **Don't** ask for notification permission yet.

### 4.2 Submit a brief (under 60 s, 4 steps with a progress bar, draft saved after each step)
1. **Service:** 3 large tiles (pre-filled if the user came from a service page).
2. **Budget (QAR):** chips for Not sure, under 500, 500–1,000 and 1,000–2,000.
3. **Deadline:** chips for Flexible, Within a month, 2 weeks and ASAP.
4. **Details (optional):** name, a text box with a voice-dictation hint, and up to 3 files of 10 MB each from the system picker, checked for size as each file is added.
5. **Review → Send:** the brief is saved to the backend (the files upload directly to storage) → success screen with a **reference code** and "what happens next" → an optional button to continue on WhatsApp with a pre-filled message.
6. Ask for **notification permission now**, with the reason: "We'll tell you when Omar replies."

### 4.3 Contact
WhatsApp opens with a greeting in the current language. If WhatsApp isn't installed, the app falls back to email.

### 4.4 Track a project
A push notification or a deep link (`vizo.qa/p/AB12CD`) opens the project, or the client enters the code in the Projects tab. They see the timeline and the current milestone, preview its file, then tap **Approve** (with a confirmation) or **Request changes** (a note plus an optional attachment). Omar is notified, and the status updates live.

### 4.5 Task management (Jira-inspired, simplified for clients)

Clients aren't project managers, so keep Jira's structure but drop its complexity. Omar manages tasks from the admin panel; the client sees and interacts with them in the app.

**Task fields**
- Title, description (rich text), **status**, **priority** (Low / Medium / High / Urgent, with icon and color), milestone, assignee (Omar or the client, e.g. "Client: send logo"), due date, labels (Design, Content, Dev, Video, Revision), checklist/subtasks with a % bar, attachments, a key like **VZ-12**, and a watchers list.
- Every task has its own comment thread (§4.6) and a history ("Omar moved VZ-12 to Review · 2h").

**Statuses (fixed workflow for v1):** To do → In progress → **Client review** → Done. *Blocked* is a flag, not a column, and must carry a reason ("Waiting for client content").

**Views**
- **Board:** columns that scroll horizontally, one per status, with drag-and-drop for Omar in the admin panel (and on mobile with long-press, if the client is allowed to move a task). On phones, the board shows one column at a time with a segmented control and swipe between columns, since 4 narrow columns are unreadable.
- **List:** grouped by milestone, with filter chips (Mine, Waiting on me, Due this week, Blocked) and sorting.
- **"Waiting on me"** card on the Overview and Home screens: the tasks assigned to the client, with due dates. This is the most important view for clients.
- **Task detail:** a bottom sheet that expands to full screen, with status, fields, checklist, attachments, the thread and a big action button for the current step (e.g. **Approve**, **Request changes**, **Upload content**).

**Client permissions (v1)**
- Can view all tasks Omar marks as visible (internal tasks stay hidden), comment, tick their own checklist items, upload files and approve or request changes on tasks in *Client review*.
- Can create a **Request** (a task in a "Requests" lane: "Can we change the hero color?"). Omar triages it into a task, schedules it, or declines it with a reason. This keeps scope creep visible.
- Can't edit Omar's tasks, change priority or delete anything.

**Admin panel (Omar)**
- Full board across all projects, plus a "My day" list: overdue tasks, tasks waiting on clients, new requests and unread threads.
- Templates: a starting task list per service (Website, Video, Presentation) that gets created with each new project, editable afterwards.
- Bulk actions, keyboard shortcuts and quick-add ("VZ hero section #design !high @friday").

### 4.6 Feedback and communication (Slack-inspired)

The goal is to replace scattered WhatsApp feedback with organized, searchable conversations attached to the work.

**Structure**
- **#general** channel per project for open discussion.
- **Threads** on every task, milestone and file version. Feedback lives next to the thing it's about, as in Slack's reply-in-thread.
- **Deliverable feedback:** on an image or design, tap to drop a numbered pin and comment on it; on a video, comment at a timestamp ("0:42 — logo too small"); on a PDF or deck, comment per page. Each pinned comment can become a task in one tap ("Convert to task").

**Message features**
- Text with basic formatting, links with previews, attachments (images, PDF, video up to the size limits), @mentions (@Omar, @client), emoji reactions (👍 ✅ 👀 ❤️ and a picker) and editing within 15 minutes with an "edited" label.
- Message states: sending → sent → seen (per participant). Typing indicator. Unread counters on the project, tab and thread.
- **Mark as resolved** on feedback threads. Resolved threads collapse, and the task shows "3/4 feedback items resolved".
- Pinned messages per channel (e.g. brand colors, final URLs).
- **Quick replies** chips for clients: "Looks great ✅", "Small changes needed", "Let's discuss".

**"What's done so far" (progress visibility)**
- **Overview summary card:** % of tasks done, current milestone, last 3 completed items, what's next, and anything waiting on the client.
- **Activity feed:** task completed, file uploaded, milestone approved, comment added, filterable by type.
- **Weekly digest:** a push notification plus an in-app card every Thursday, written by Omar or auto-generated from activity: done this week, coming next week, needed from you.
- **Rate a milestone:** after each approval, a 1–5 rating with an optional comment, which goes into the client-satisfaction metric (§11) and, with permission, can become a testimonial on the website.

**Notifications (avoid spam, as in Slack's settings)**
- Default: push for @mentions, replies in threads you're in, tasks assigned to you, status changes to *Client review*, and the weekly digest.
- Per-project settings: All / Mentions & my tasks / Nothing. Quiet hours (default 22:00–08:00 Qatar time). Bundle bursts: "Omar posted 4 updates in Bakery website".
- Every push deep-links to the exact task, thread or file.

**Real-time and offline**
- Messages, reactions, task moves and typing indicators update live over a WebSocket.
- Messages written offline are queued with a "Pending" state and sent in order on reconnect. The last 200 messages per channel and all open tasks are cached for offline reading.

---

## 5. UX principles

**Arabic RTL done properly**
- Mirror the layout, navigation order, back arrows and progress direction.
- Don't mirror logos, media controls, or the terminal's code text (that stays LTR inside RTL).
- Use **IBM Plex Sans Arabic** (a subset) at a slightly larger size with more line height.
- Write QAR as "ر.ق" in Arabic, and offer Arabic-Indic digits as a setting.
- Have the copy written in Arabic, not machine-translated.

**Dark/light parity**
- Keep #191a23 as the dark surface. Use matching tokens for both themes, and check contrast (WCAG AA) in both.
- Default to the system theme.
- Reuse the site's sun/moon/star/cloud animation for the theme toggle.
- Avoid pure black and pure white.

**Terminal motif as an accent**
- Show `whoami`, `ls services` and `cat work.txt` as chips that "type out" short answers.
- The chips `help · contact · hire` lead to the FAQ, Contact and the brief form.
- Use a monospace font only for codes and status lines. The motif never replaces plain, clear buttons.

**Accessibility**
- Touch targets of at least 48 dp, and content descriptions on every icon and chip.
- TalkBack announces milestones, e.g. "Step 3 of 6, Design, in progress".
- Logical focus order, also mirrored in RTL.
- Layouts work at 200% font scale.
- Typing animations turn off when the system's "Remove animations" setting is on.
- Status is never shown by color alone.

**Empty states**
- The portfolio says: "First projects in progress — yours could be featured here." Concept pieces are clearly labeled as concepts.

**Offline-friendly**
- Cache Services, About and the last project snapshot, with a "last updated" time.
- Briefs and feedback queue up and send on reconnect, showing a "Pending" chip.
- Uploads resume where they stopped.
- Offline shows a gentle banner, never a blocking error.

**Micro-interactions**
- A blinking cursor while loading, a check-mark morph on submit, and a progress ring that fills per milestone.
- Light haptics on chip selection and approvals.
- Motion kept under 300 ms.

---

## 6. Technology choice

| Approach | Perf | UX | Solo MERN speed | Maintenance | Code sharing with site | Total |
|---|---|---|---|---|---|---|
| TWA/PWA wrapper | 3 | 2 | 5 | 5 | 5 | 20 |
| **React Native (Expo)** | 4 | 4 | 5 | 4 | 4 | **21** ✅ |
| Flutter | 4 | 4 | 2 | 4 | 1 | 15 |
| Kotlin + Compose | 5 | 5 | 2 | 3 | 1 | 16 |

**Decision: Expo (React Native + TypeScript, New Architecture, Hermes).**
- Omar already knows TypeScript and React.
- The app shares Zod schemas, API types, i18n JSON and design tokens with the website.
- EAS handles builds, store submission and over-the-air JS fixes.
- expo-notifications covers FCM push.
- A TWA was rejected because Play reviewers may treat it as a thin website wrapper, and it has weak push and file upload.
- Kotlin modules remain an escape hatch if one screen ever needs native performance.

**Platform requirements (check again at project start):**
- Latest Expo SDK is 58 (React Native 0.88).
- Google Play requires **target API 36** for new apps and updates.
- **minSdk 24.**
- Edge-to-edge layout is required.

---

## 7. Architecture

### 7.1 Repository (pnpm + Turborepo monorepo)
```
vizo/
├─ apps/
│  ├─ web/          # existing Next.js website (stays on Vercel)
│  ├─ mobile/       # Expo app
│  ├─ api/          # Node + TypeScript API (Fastify) — runs in Docker
│  └─ admin/        # Omar's admin panel (React/Vite, served by Caddy) — Docker
├─ packages/
│  └─ shared/       # Zod schemas, API types + client, i18n EN/AR JSON, design tokens
├─ infra/
│  ├─ docker-compose.yml
│  ├─ Caddyfile
│  └─ backup/
└─ .github/workflows/
```

### 7.2 Mobile app layers
- **UI:** Expo Router (file-based routes that match the website routes and deep links).
- **Feature hooks:** brief, services, projects, contact.
- **Data:** TanStack Query over the typed API client; the cache is persisted to **MMKV** and refreshed in the background (stale-while-revalidate).
- **Forms:** react-hook-form with the **same Zod schema as the website** for validation.
- **UI state:** Zustand (theme, language, brief draft).
- **Platform:** expo-notifications, expo-document-picker, expo-secure-store (project tokens), expo-linking.
- **Offline queue:** every submission carries an **idempotency key**, so retries never create duplicates.
- **i18n:** i18next with the shared JSON files. A language switch calls `I18nManager.forceRTL` and reloads. Styles use start/end, never left/right.

### 7.3 Backend: self-hosted with Docker on a VM

| Service | Image | Purpose |
|---|---|---|
| `caddy` | `caddy:2-alpine` | Reverse proxy with **automatic HTTPS**; serves the admin panel's static files |
| `api` | `ghcr.io/<you>/vizo-api` (multi-stage Node 22 alpine) | REST API: briefs, projects, milestones, files, feedback, push |
| `mongo` | `mongo:7` | Database (fits Omar's MERN experience) |
| `minio` | `minio/minio` | S3-compatible file storage; the app uploads to it **directly with presigned URLs** |
| `backup` | small cron container | Nightly `mongodump` + MinIO mirror to off-site storage |

- **Push:** the API sends FCM HTTP v1 messages through firebase-admin. Only a Firebase project for messaging is needed; there's no other Firebase lock-in.
- **New-brief alerts:** email via Resend or SMTP, plus an optional Telegram or WhatsApp-link notification to Omar.
- **Auth:**
  - v1: a project code exchanged for a signed project token, stored in SecureStore.
  - v1 admin: a single-admin login with a strong password and TOTP.
  - v2: client magic links.
- **Real-time:** **Socket.IO** on the `api` service (rooms per project and per thread) for messages, reactions, typing indicators, read receipts and live task moves. Caddy proxies WebSockets automatically. One API instance is enough for v1; add the Redis adapter (a `redis:7-alpine` service) only when running more than one instance. Clients fall back to refetching via TanStack Query if the socket drops.
- **Jobs:** a `worker` container (same image as `api`, different command) sends pushes, notification bundles, the weekly digest and emails from a MongoDB-backed queue (Agenda), so the API stays fast.
- **Search (v2):** MongoDB text indexes on tasks and messages; Meilisearch container if it outgrows that.
- **Abuse protection:** rate limiting, Play Integrity check on brief submission, file type and size checks on the server (10 MB, 3 files).
- **Domains:** `api.vizo.qa`, `admin.vizo.qa`, `files.vizo.qa`. Moving the website itself to a custom domain is also recommended, so App Links don't break later.

### 7.4 Data model (v1)
- `Brief`: service, budget, deadline, name, details, fileKeys, locale, refCode, status, createdAt
- `Project`: code, title, clientName, locale, status, milestones[], pushTokens[]
- `Milestone`: name, status, dueDate, files[], feedback[]
- `Feedback`: type (approve/changes), note, attachments, rating (1–5), createdAt
- `Task`: key (VZ-12), projectId, milestoneId, title, description, status, priority, labels[], assignee (omar/client), dueDate, checklist[{text, done}], attachments[], visibleToClient, blockedReason, isRequest, order, watchers[], createdAt, updatedAt
- `Channel`: projectId, name (#general), pinnedMessageIds[]
- `Message`: channelId, threadParent (task/milestone/file/message id, or null), authorId, body, attachments[], mentions[], reactions[{emoji, userIds}], pin ({x, y} on an image, timestamp on a video, page on a PDF), resolved, editedAt, clientMsgId (idempotency), createdAt
- `ReadState`: userId, channelId/threadId, lastReadAt (unread counters and seen receipts)
- `Activity`: projectId, actor, type (task_moved, file_uploaded, milestone_approved, comment_added…), refId, meta, createdAt; drives the feed and the weekly digest
- `NotificationPref`: userId, projectId, level (all/mentions/none), quietHours
- Indexes: `Task {projectId, status, order}`, `Message {channelId, threadParent, createdAt}`, `Activity {projectId, createdAt}`

---

## 8. Performance budget (mid-range phone, e.g. Galaxy A15 class)

| Metric | Budget | How |
|---|---|---|
| Cold start to first frame | < 1.5 s (p90 < 2 s) | Hermes bytecode, Baseline Profile, native splash, lazy-loaded routes, nothing synchronous at startup except MMKV |
| Home usable | < 2 s from cache, < 3 s on network | Draw from the persisted cache, then refresh in the background; set up analytics and FCM after the first frame |
| Smoothness | 60 fps, < 1% janky frames | FlashList, Reanimated on the UI thread, memoised list rows |
| Download size | < 25 MB per device | AAB splits, R8 and resource shrinking, unused fonts and modules removed |
| Memory | < 200 MB peak | expo-image down-sampling and a capped cache |
| Network | Home < 300 KB on first load, < 50 KB on repeat visits | WebP/AVIF images sized per screen, ETags, thumbnails instead of autoplaying video, compression before upload |
| Chat | Message appears for the other side < 300 ms; 60 fps scrolling with 1,000+ messages | Inverted FlashList with stable keys, paginated history (50 per page), optimistic sending, images as thumbnails until tapped |
| Task board | Opens < 500 ms from cache; drag-and-drop at 60 fps | Cached board, Reanimated + Gesture Handler drag on the UI thread, optimistic moves with server reorder |
| API | p95 < 200 ms | Mongo indexes on `code` and `refCode`, gzip/zstd through Caddy |

**Enforcement:** Flashlight or Macrobenchmark runs in CI, and an AAB size check fails the build if it grows more than 5%.

---

## 9. Quality, privacy and release
- **Tests:**
  - Jest + React Native Testing Library for the app.
  - Shared Zod schemas tested once.
  - Vitest + Supertest for the API.
  - **Maestro** end-to-end flows run in **both EN and AR**: submit a brief, open a project by code, approve a milestone, switch language.
- **Crash reporting and analytics:** Sentry with PII scrubbing; opt-in, self-hosted Aptabase or PostHog with no advertising ID.
- **CI/CD (GitHub Actions):**
  - Lint, typecheck and tests.
  - **Mobile:** EAS Build → EAS Submit (internal → closed → production); EAS Update for JS-only fixes.
  - **Backend:** build the Docker images → push to GHCR → deploy to the VM over SSH.
- **Google Play:**
  - Developer account ($25 one-off, plus identity verification).
  - **Personal accounts must run a closed test with at least 12 testers for 14 days in a row before production.** Recruit testers early.
  - Fill in the Data safety form (name, files, crash logs; encrypted in transit; deletion on request).
  - Publish the privacy policy and a data-deletion page.
  - Complete the content rating and write the store listing in EN and AR.
- **App Links:** host `/.well-known/assetlinks.json` on the website, with `autoVerify` for `/p/*`, `/services/*`, `/brief` and their `/ar/` versions.

---

## 10. Milestones (solo, part-time about 15 h/week)

| # | Milestone | Effort |
|---|---|---|
| 1 | Monorepo, shared package, API, Docker stack on the VM, admin list, brief email | 2 wk |
| 2 | App shell: navigation, theme, i18n/RTL, Services/About from cache | 2 wk |
| 3 | Native brief form with uploads and offline queue; Contact | 1.5 wk |
| 4 | Projects: code linking, Overview timeline, files, approvals; push and admin "notify" | 2 wk |
| 5 | **Tasks:** data model, admin board with templates and drag-and-drop, client board/list, "Waiting on me", task detail, requests lane | 2.5 wk |
| 6 | **Chat and feedback:** Socket.IO, channels and threads, reactions, mentions, pinned comments on images/videos/PDFs, resolve, unread counts, worker, notification settings, activity feed, weekly digest, milestone rating | 3 wk |
| 7 | Performance pass (incl. long chat lists and boards), Baseline Profile, Maestro tests in EN and AR, Sentry | 1.5 wk |
| 8 | Closed test (14+ days), fixes, Play listing in EN and AR, launch | 2.5 wk |
| | **v1 total** | **about 17 weeks** |
| | *Faster option:* ship v1 at about 11 weeks with Tasks as a read-only list and per-task comments only, then add the full board and chat in v1.1 | |
| v2 | Accounts, chat, comments, payments, case studies | 5–6 wk |

---

## 11. Success metrics
- **Lead capture:**
  - 60% or more of people who start a brief complete it.
  - Median completion time under 60 s.
  - Track drop-off per step and the brief → paid conversion rate.
- **Portal value:**
  - 70% or more of active clients install the app.
  - Fewer "any update?" WhatsApp messages per project.
  - Shorter time from file upload to approval.
  - Push opt-in of 60% or more.
  - Share of feedback given in-app instead of WhatsApp (target 80% or more).
  - Median time for the client to act on "Waiting on me" tasks (should fall).
  - Feedback threads resolved per milestone; revision rounds per project.
  - Average milestone rating of 4.5 or higher.
- **Quality:**
  - 99.5% or more crash-free sessions.
  - Play rating of 4.5 or higher.
  - Zero critical accessibility issues.
  - Track Arabic sessions as a share of all sessions.

## 12. Risks and mitigations
| Risk | Mitigation |
|---|---|
| The 12-tester / 14-day rule delays launch | Start the closed test right after milestone 3; recruit past clients and contacts now |
| RTL bugs | Logical styles only; full Maestro suite in Arabic; tell users a language switch restarts the app |
| Uploads failing on mobile data | Presigned direct uploads, compression, retries, resumable progress |
| Spam briefs | Play Integrity, rate limits, Turnstile on the web form |
| VM goes down or loses data | Docker restart policies, health checks, nightly off-site backups, a tested restore drill, uptime monitor |
| Expo SDK upgrades every few months | Upgrade once per SDK; avoid unmaintained libraries |
| Solo bus factor | Infrastructure as code (compose + Caddyfile), `.env.example`, `RUNBOOK.md` |

---

## Appendix A — Shipping the backend with Docker on a VM

> The **Android app itself doesn't run in Docker**. It ships as an AAB on Google Play. Docker ships the **backend** (API, database, file storage, admin panel, HTTPS proxy) so it runs the same on your laptop and on the VM.

### A1. Pick and create the VM
- Any VPS works: Hetzner, DigitalOcean, Vultr, AWS Lightsail, Azure, GCP.
- **Start size:** 2 vCPU, 4 GB RAM, 80 GB SSD, Ubuntu 24.04 LTS (about $6–12 a month).
- Choose a region near Qatar (Bahrain, the UAE, or Frankfurt) for low latency.
- Add your **SSH key** while creating the VM, and note its public IP.

### A2. DNS
At your domain registrar, create **A records** pointing at the VM's IP: `api`, `admin`, `files`. Caddy needs these before it can get HTTPS certificates.

### A3. Secure the server (once)
```bash
ssh root@YOUR_VM_IP
adduser omar && usermod -aG sudo omar
rsync --archive --chown=omar:omar ~/.ssh /home/omar   # copy your key
# edit /etc/ssh/sshd_config: PermitRootLogin no, PasswordAuthentication no
systemctl restart ssh
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable
apt update && apt upgrade -y && apt install -y unattended-upgrades fail2ban
```
From now on, log in with `ssh omar@YOUR_VM_IP`.

### A4. Install Docker
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker omar   # log out and back in
docker --version && docker compose version
```

### A5. Files in the repo (`infra/`)
**`apps/api/Dockerfile`** (multi-stage, small image, non-root user):
```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter api build && pnpm --filter api deploy --prod /out

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out .
USER node
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "dist/server.js"]
```

**`infra/docker-compose.yml`**
```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./admin-dist:/srv/admin:ro
      - caddy_data:/data
    depends_on: [api]

  api:
    image: ghcr.io/YOUR_GITHUB_USER/vizo-api:latest
    restart: unless-stopped
    env_file: .env
    depends_on:
      mongo: { condition: service_healthy }

  worker:                       # pushes, digests, emails
    image: ghcr.io/YOUR_GITHUB_USER/vizo-api:latest
    command: ["node", "dist/worker.js"]
    restart: unless-stopped
    env_file: .env
    depends_on:
      mongo: { condition: service_healthy }

  mongo:
    image: mongo:7
    restart: unless-stopped
    env_file: .env
    volumes: [mongo_data:/data/db]
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      retries: 5

  minio:
    image: minio/minio
    restart: unless-stopped
    command: server /data --console-address ":9001"
    env_file: .env
    volumes: [minio_data:/data]

volumes:
  caddy_data:
  mongo_data:
  minio_data:
```
Only Caddy publishes ports. Mongo and MinIO stay on Docker's private network.

**`infra/Caddyfile`**
```
api.vizo.qa {
  encode zstd gzip
  reverse_proxy api:3000
}
files.vizo.qa {
  reverse_proxy minio:9000
}
admin.vizo.qa {
  encode zstd gzip
  root * /srv/admin
  try_files {path} /index.html
  file_server
}
```

**`infra/.env.example`** (copy it to `.env` on the server and **never commit `.env`**):
```
MONGO_INITDB_ROOT_USERNAME=vizo
MONGO_INITDB_ROOT_PASSWORD=change-me
MONGO_URL=mongodb://vizo:change-me@mongo:27017/vizo?authSource=admin
MINIO_ROOT_USER=vizo
MINIO_ROOT_PASSWORD=change-me-long
S3_ENDPOINT=https://files.vizo.qa
JWT_SECRET=generate-64-random-chars
FCM_SERVICE_ACCOUNT_JSON=base64-encoded-json
RESEND_API_KEY=...
ADMIN_EMAIL=omartarekesmat@gmail.com
```

### A6. Test locally first
```bash
cd infra
cp .env.example .env            # fill in values
docker compose up -d --build    # use a local build tag while developing
docker compose ps               # all services "healthy"/"running"
docker compose logs -f api
```

### A7. Build and publish the image with CI
A GitHub Actions workflow runs on every push to `main`:
1. Lint and test.
2. `docker build` the API image.
3. Push it to **GHCR** as `ghcr.io/YOUR_GITHUB_USER/vizo-api:latest` and `:<git-sha>`.
4. Build the admin panel and copy `admin-dist/` to the VM.
5. SSH into the VM and run `docker compose pull && docker compose up -d`.

Store `VM_HOST`, `VM_USER` and `VM_SSH_KEY` as GitHub **Secrets**.

Hardening for the pipeline:
- **Trivy-scan** each image before pushing it.
- Run database migrations as a one-shot `api migrate` container before the new API starts.
- After deploying, curl `/health`. If it fails, redeploy the previous `:<git-sha>` tag automatically.
- Keep the FCM JSON and DB passwords in Docker `secrets:` (`/run/secrets`), never inside images.

> Database choice: MongoDB is chosen because you already know MERN. Postgres (with Drizzle) is the stricter alternative for relational data; swap the `mongo` service for `postgres:17-alpine` if you prefer it.

### A8. First deployment on the VM
```bash
ssh omar@YOUR_VM_IP
mkdir -p ~/vizo && cd ~/vizo
# copy docker-compose.yml, Caddyfile, admin-dist/ here (scp or git clone of infra/)
nano .env                       # real secrets; then: chmod 600 .env
echo YOUR_GHCR_TOKEN | docker login ghcr.io -u YOUR_GITHUB_USER --password-stdin
docker compose pull
docker compose up -d
docker compose ps
curl https://api.vizo.qa/health   # → {"ok":true}
```
Caddy gets the HTTPS certificates automatically on the first request.

### A9. Updates
Push to `main` and CI deploys automatically. To update by hand:
```bash
cd ~/vizo && docker compose pull && docker compose up -d && docker image prune -f
```
To roll back, set the image tag to an earlier `:<git-sha>` and run `docker compose up -d`.

### A10. Backups, monitoring and maintenance
- **Nightly backup** (cron on the VM, or a backup container):
  ```bash
  docker compose exec -T mongo mongodump --archive --gzip -u vizo -p "$PASS" --authenticationDatabase admin > backup-$(date +%F).gz
  ```
  Then copy it **off the server** with `rclone` to Backblaze B2 or Cloudflare R2, and mirror the MinIO bucket the same way. Keep 14 daily and 8 weekly copies.
- **Test a restore** once a month on your laptop.
- **Monitoring:** an Uptime Kuma or UptimeRobot check on `/health`; `docker compose logs`, with log rotation set in `/etc/docker/daemon.json` (`max-size: 10m`, `max-file: 3`).
- **VM snapshots:** turn on the provider's weekly snapshots as a second safety net.
- **Security:** keep unattended upgrades on, update the Docker images monthly, keep only ports 22, 80 and 443 open, and keep secrets only in `.env`.
