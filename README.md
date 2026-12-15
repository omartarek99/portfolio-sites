# Vizo

The public website of **Vizo**: website design and AI video creation. English and Arabic (RTL), light and dark mode. Visitors create an account and request a project in the client portal; WhatsApp and email are there for questions (no payments or plans).

Built with Next.js 16 (Cache Components), React 19, Tailwind CSS 4, next-intl and GSAP.

## Run it

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
npm run dev
```

Open http://localhost:3000 (Arabic: http://localhost:3000/ar). The marketing pages run without any keys. The portal needs `DATABASE_URL`.

## Pages

| Route | What it is |
|---|---|
| `/` | Home |
| `/services` | Services and **Recent work** (`/showcase` redirects to `/services#work`) |
| `/about` | About |
| `/legal/<doc>` | Legal pages (an unknown document is a real 404) |
| `/demo/<template>` | A live demo website rendered from a template (`/demo/<template>/ar` for Arabic) |
| `/register`, `/login` | Client accounts |
| `/portal`, `/portal/<id>` | Customer portal: My projects, and each project with its request details, progress, contact details, Add information (text and files), milestones and messages |
| `/dashboard` | Team dashboard (admin and team members only) |
| `/dashboard/requests`, `/dashboard/requests/<id>` | Customer requests and the New project form; one request with the customer, status, progress, private notes and the chat with the customer (admin only) |
| `/dashboard/tasks` | Task management: the team's task board by person (admin and team) |
| `/dashboard/showcase` | Add work to Recent work on the Services page (admin only) |
| `/dashboard/admin` | Admins, team members and customer accounts (admin only) |

Put `/ar` in front of any path for Arabic. `/en/...` redirects to the path without a prefix. Routing lives in `src/proxy.ts`.

## Client portal

Clients register and log in at `/register` and `/login`. Once signed in, the home page greets them by name, and the 3-line menu at the top right shows their account (name, email), **My projects** (`/portal`) and **Log out**. Every **Request a project** button goes to Services: picking a service shows its examples, then **Request your project** opens a window with the request form (a signed-in customer's request lands in their projects and the team's Requests; a visitor's becomes an enquiry tagged with the service). Each project has a milestone board (To do, Doing, Review, Done) and an updates thread. A client can move a milestone that is in Review to Doing or Done. Everything else is the admin's job. A client can also request a project from `/portal` (service, budget, deadline, details and files); it waits as "Waiting for review" until the admin accepts or declines it. One client can have 3 requests waiting at most.

- **The first account registered becomes the admin.** Everyone after that is a client. Register your own account first on a fresh database.
- Data is in Postgres (Neon) through `DATABASE_URL`. The tables are created on first use, so there's nothing to migrate.
- Sessions are signed httpOnly cookies that last 30 days. The signing key comes from `DATABASE_URL`, so changing that URL signs everyone out.
- Code: `src/lib/portal` (database, auth, actions), `src/components/portal`, `src/app/(platform)/(marketing)/portal`.

## Team dashboard

`/dashboard` is the Vizo team's own workspace, and, with the customer project page `/portal/<id>`, the only place with the frosted-glass look (`.vz-app`, `.vz-glass` in `src/app/globals.css`). After logging in, the admin and team members are sent here instead of `/portal`; anyone else gets a 404.

- **Layout:** an app of its own (`src/app/(platform)/(app)`), without the website's menu and footer: a glass side bar on the left with Overview, Task management, Requests, Showcase and Admin (team members see Overview and Task management), Back to the website, who is signed in and Log out. Language and theme follow what was last chosen on the website. Icons only on tablets and phones.
- **Requests:** status cards (Waiting, In progress, Declined, All) filter the list, and each waiting request has **Accept request** and **Decline** buttons (also on its page). Each request carries the phone (WhatsApp) and email the customer gave in the form (`projects.phone`, `projects.email`); its page has **Send email** and **Send WhatsApp** buttons.
- **Website enquiries** (visitors without an account) are listed at the bottom of Requests. A request whose last message is the customer's shows **Needs a reply**; the chat and reply box are at the bottom of its page.
- **24-hour reply:** a new request posts an automatic message under the customer's own (`messages.event = 'received'`): the team will contact them within 24 hours.
- **Task management** (`/dashboard/tasks`, admin and team): counts (To do, In progress, Done, Overdue), the task board filtered to one person (`?who=<id>`, new tasks default to that person) and the New task form. The side bar badge is your own open tasks.
- **Admin (admin):** admins and team (open tasks each), add or remove team members, make an admin, and every customer account.
- **Analytics (admin, top of Overview):** counted live from the database: customers, projects and website enquiries (with this month's new ones), acceptance rate, average progress of active projects, overdue tasks and messages in the last 30 days; charts for the last 6 months, projects by status, requests by service (`projects.service`, or the blurb for older requests) and each team member's open tasks (`src/components/portal/Analytics.tsx`).
- **Requests** (admin only, `/dashboard/requests`): every customer request, filterable by status (Waiting, In progress, Declined), with the **New project** form beside it. Opening one shows the customer (name, email, since when, how many projects), what they asked for, a status and a progress (0–100%, also shown on the customer's project card while it has no milestones), **private notes** only the team sees (`notes` table), and at the bottom the whole conversation with the customer with a reply box. Actions in `src/lib/portal/requests.ts`.
- **Team tasks** (on Task management): a board (To do, In progress, Done). Each task can have an assignee from the team, a due date (shown in red when late) and a link to a client project. The admin can delete any task, a team member only their own.
- **Client projects** (Overview): every project with its client and progress. The admin opens one on its request page in the dashboard; new projects are made with the New project form on Requests.
- **Team** (on Admin): who is on the team. To add someone, they register a normal account, then the admin picks it under **Add to the team**. **Remove** turns them back into a client.
- **Showcase** (admin only, `/dashboard/showcase`): add a piece of work (category, title, description, link, picture) to Recent work on the Services page, or delete one. It shows first in its category, next to the work kept in code (`WorkSection`, `featured.tsx`). Pictures upload to Vercel Blob under `showcase/`; without `BLOB_READ_WRITE_TOKEN` the form asks for a picture address instead.
- Code: `src/app/(platform)/(app)/dashboard`, `src/lib/portal/team.ts` and `src/lib/portal/showcase.ts` (actions), `src/lib/showcase.ts` (the cached list Recent work reads), the `tasks` and `showcase` tables in `src/lib/portal/db.ts`, text under `team` in `portal.json`.

## Environment variables

| Variable | Needed for |
|---|---|
| `DATABASE_URL` | The client portal (Postgres connection string) |
| `NEXT_PUBLIC_APP_URL` | Canonical and Open Graph links (e.g. `https://your-domain.com`) |
| `APP_NAME` | Product name everywhere (default `Vizo`) |
| `BLOB_READ_WRITE_TOKEN` | File uploads in the portal's project request (Vercel Blob). Without it, the form offers no uploads. |

Files attached to a project request go from the signed-in client's browser straight to Vercel Blob under `enquiries/`, and their links open the request's message thread. Page visits are counted with Vercel Analytics.

## Edit content

- **Text:** `src/i18n/messages/{en,ar}/{common,nav,marketing,portal}.json`. Keep both languages on the same keys (a test checks). Write `{app}` for the product name.
- **Contact details:** `src/components/marketing/site.tsx` (`WHATSAPP`, `EMAIL`).
- **Recent work:** six categories in `src/components/marketing/sections.tsx` (websites, presentations, explainer videos, event invitations, mini games, menu pages). Add a piece of work to its list there; an empty category shows "Coming soon". Websites are listed in `featured.tsx`.
- **Showcase video:** `public/showcase-explainer.webm`.
- **Theme colours:** light and dark tokens in `src/app/globals.css`.
- **Website demos:** `src/templates/<id>/template.json`, built from the section library in `src/blocks`.
  - Check a template with `npx tsx scripts/check-template.ts`.
  - Hide a demo by adding its id to `src/templates/hidden.ts`. Its `/demo/<id>` page then returns 404.
  - Refresh the preview images with `npm run screenshots` while the dev server is running.

## Checks

```bash
npm test
npx tsc --noEmit
npx eslint src tests scripts
```

`npm run format` runs Prettier.

## Deploy

Deploy on Vercel. Set the environment variables above in the project settings. HSTS comes from Vercel. The other security headers are in `next.config.ts`.

## Project structure

```
src/
  app/(platform)/   the Vizo site: marketing pages, login/register, portal
  app/(sites)/      renders the demo websites (reached through /demo/...)
  app/api/upload/   issues Vercel Blob upload tokens to signed-in clients
  blocks/           section library the demos are built from
  templates/        demo websites (one template.json each)
  components/       marketing and portal components
  i18n/             next-intl setup and the en/ar messages
  lib/portal/       portal database, auth and server actions
  themes/           palettes, fonts and backgrounds for the demos
  proxy.ts          locale and /demo routing, real 404s
scripts/            template check, screenshots, font sync
tests/unit/         Vitest tests
docs/               the original product spec, design notes and template guide
```
