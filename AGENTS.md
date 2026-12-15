<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Vizo site — project guide

The public website of **Vizo**: website design and AI video creation. Contact is WhatsApp (+974 7741 8054) and email. Pricing is one-time per product in QAR (`/pricing`, `src/components/marketing/Pricing.tsx`); the PayPal buttons are disabled placeholders until PayPal is linked. There are no monthly or yearly plans. Clients register and log in to a portal (`/portal`): projects, a Jira-style milestone board and a Slack-style updates thread per project. Code in `src/lib/portal` (Postgres via `DATABASE_URL`, tables self-create; signed-cookie sessions; the first registered account is the admin; an admin can make another registered account an admin from /dashboard).

Roles are `admin`, `team` and `client`. `/dashboard` is the team dashboard (admin and team only, else 404): customer requests (portal project requests and public-form enquiries), a task board (`tasks` table), every client project with a New project form, and the team list, where the admin adds a registered account to the team or removes it. Actions in `src/lib/portal/team.ts`. Staff who open `/portal` are redirected to `/dashboard`; `/portal` is the customers' page. `/dashboard/requests` (admin only) lists customer requests; `/dashboard/requests/<id>` shows the customer, status, `projects.progress` (0-100) and private `notes` (never shown to customers), actions in `src/lib/portal/requests.ts`. The tab header is `DashboardHeader` in `src/components/portal/DashboardNav.tsx`. Signed-in header: `AccountLink` (3-line account menu, home `Welcome`); Request buttons go to `/services#work`, where each category ends with `ServiceRequest` (dialog: `RequestForm` when signed in, else `LeadForm` with the service as `topic`). `/dashboard/showcase` (admin only) adds work to Recent work on /services: `showcase` table, actions in `src/lib/portal/showcase.ts`, read by `WorkSection` through the cached `showcaseItems()` in `src/lib/showcase.ts` (tag `showcase`, refreshed with `updateTag`); pictures upload to Blob under `showcase/` (admin only, checked in `/api/upload`). It lives in its own route group `src/app/(platform)/(app)` (layout with the glass `DashboardSidebar`, no site header or footer; fonts shared via `src/components/marketing/fonts.ts`). It is the only page with the glass look (`.vz-app`, `.vz-glass*` in `globals.css`); keep glass out of other pages.

- Pages: `src/app/(platform)/(marketing)` — home, `/services` (with Recent work: a grid of six categories, each opening a carousel), `/pricing`, `/about`, `/legal/[doc]`, `/login`, `/register`, `/portal`. `/showcase` is gone and redirects to `/services#work` (`next.config.ts`). The header, footer, theme switch and WhatsApp button live in `src/components/marketing`.
- Routing: `src/proxy.ts` handles `/ar` (Arabic), `/en` (redirects to no prefix), `/demo/...` and real 404s.
- Copy: next-intl, `src/i18n/messages/{en,ar}/{common,nav,marketing,portal}.json`. Both languages, same keys (a test checks). Write `{app}` for the product name. Only video copy says "AI".
- Theme: light/dark tokens in `src/app/globals.css` (`bg-vz-bg`, `text-fg`, `text-vz-accent`). Never hard-code white or black text outside image overlays.
- Featured websites: `src/components/marketing/featured.tsx`. The entry marked `isNew` (now Lusail Twin Towers) also gets a glowing card on the home page (`NewProjectSpotlight`, `.vz-aura` in globals.css); in Recent work it leads the Websites carousel like any other project.
- Website demos (Recent work on Services): `/demo/<template>` (Arabic: `/demo/<template>/ar`) renders `src/templates/<id>/template.json` with the block library in `src/blocks`. The proxy rewrites it to `src/app/(sites)/s/[host]/[locale]`; `/s/` itself is a 404 in production. Demos listed in `src/templates/hidden.ts` return 404. Validate with `npx tsx scripts/check-template.ts`.
- Project requests: the home page button leads to `/request`, a no-account enquiry form (`LeadForm`, stored in `leads`); signed-in clients use the portal (`RequestForm`). Login allows 10 tries per visitor and email in 15 minutes. File uploads go to Vercel Blob through `/api/upload`, signed-in users only (needs `BLOB_READ_WRITE_TOKEN`).
- RTL: logical properties only (ms/me/ps/pe/start/end).
- Next 16.4 with Cache Components: no `dynamic`/`revalidate` exports; no `new Date()` or random values in server components.
- Checks: `npx tsc --noEmit`, `npx eslint src tests scripts`, `npm test`. Keep machine load low: no parallel heavy jobs.
