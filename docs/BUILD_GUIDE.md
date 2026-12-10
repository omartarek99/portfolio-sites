# Vizo Android — Build Guide

Single source of truth for everyone (and every agent) working in this repo.
Product plan: `docs/VIZO_ANDROID_PLAN.md`. Live site (design reference): https://portfolio-site-ten-tau-45.vercel.app

> Priorities: **UX first, performance second, solo-dev speed third.** Android only. EN + AR (RTL) from day one.

## 0. Ground rules

1. **Own your files, touch nothing else.** Every file has one owner (§6). Never edit another owner's file. If you need a change there, finish your work and list it under `requests` in your report.
2. **No installs.** Dependencies are pre-installed. Never run `pnpm add/install`, `expo install`, `npx`-installs. If something is missing, build without it and list it under `needsDeps`.
3. **Don't run `expo export`/`expo start`** (shared `dist/` + port). Verify with `pnpm --filter @vizo/mobile typecheck` and `pnpm exec jest <your test files>` from `apps/mobile`. Other agents are editing concurrently: **fix type errors only in your own files**, ignore the rest.
4. **Ponytail.** Reuse what exists (read `packages/shared` and `src/lib`/`src/ui` first). No speculative abstractions, no one-impl interfaces, no config for constants that never change, fewest files that stay readable. Real corners cut get a `// ponytail: <ceiling → upgrade>` comment. Non-trivial logic (parsers, queues, reducers, money/security paths) gets ONE small runnable test. Trivial UI does not.
5. **Never lazy about:** input validation at trust boundaries, data-loss error handling, security, accessibility, RTL, anything the plan lists.
6. **No new global state libraries.** Server data → TanStack Query. Device prefs/session → zustand (already set up). Local UI state → `useState`.
7. **Strict TypeScript, no `any`**, no `@ts-ignore` (use `@ts-expect-error` with a reason, sparingly).
8. **Web-safe.** The app is rendered on `react-native-web` for visual QA only (never shipped). Native-only modules (haptics, notifications, secure-store, document-picker, file-system, expo-video) must be called through a guard/try-catch so the module still *imports and renders* on web.

## 1. Design system — "same design as the website"

Measured from the live site's computed styles (Dec 2026). Tokens: `packages/shared/src/tokens.ts`. Theme hook: `apps/mobile/src/theme`.

| Thing | Spec |
|---|---|
| Background / text | dark `#08090d` / `#fff` · light `#f7f8fb` / `#0b0d14`. Default = follow system (site defaults dark). Never pure black/white surfaces. |
| Accent | **`#2e5bff` in both themes** for selected chips, active states, primary progress. `c.highlight` = the site's per-theme accent (yellow `#ffcf3f` in dark) — use sparingly for emphasis (unread dots, "new"). |
| Surfaces | cards/inputs: fill `fg@3%` (`c.surface`), border `1px fg@15%` (`c.border`), muted copy `fg@62%` (`c.muted`). |
| Radii | buttons/chips/inputs **8**; terminal **20**; cards/panels **24–28**; pills 999. |
| Header | transparent/blurred bar (`bg@70%` + blur), bottom hairline `fg@20%`; logo "V" mark + "Vizo" Poppins 500 18; actions on the end side. |
| Hero/page titles | **Anton**, UPPERCASE, `skewX(-8deg)`, tracking ~0.01em, line-height ≈1.02, vertical gradient text `fg → fg@55%`. Mobile size ≈ 44. **Arabic:** Almarai 800, no skew, no uppercase, line-height 1.4. |
| Section headings | Poppins 600 30/36, tracking −0.025em, centered on marketing screens. |
| Body | Poppins 400 16/24 (AR: Noto Sans Arabic, +10–15% line-height). Small 14/20, labels Poppins 500 14. |
| Buttons | radius 8, padding 10×20, Poppins 500 14, min height 48dp. **Primary = `fg` background + `bg` text** (white button on dark, near-black on light) with leading icon. **Secondary** = transparent + `border`. Accent variant = `#2e5bff` + white. |
| Chips (service/budget/deadline) | radius 8, border `fg@15%`; **selected = `#2e5bff` fill + white text + `#2e5bff` border**. |
| Inputs | fill `fg@3%`, border `fg@15%`, radius 8, padding 10×12, Poppins 14; label above (Poppins 500 14) with muted "(optional)". |
| CTA card | `fg@3%` fill, `fg@15%` border, radius ~28, centered, soft **blue glow** rising from the bottom edge (`c.glow`). |
| Terminal card | **Inverted**: white (dark theme) / `#0b0d14` (light theme) — see `c.terminal`. Radius 20, header row with 3 muted dots (opacity .6/.4/.25) + title "Terminal — meet Vizo" (xs, muted, ellipsized), hairline under it, body monospace 14/relaxed, padding 16. Lines: muted `vizo ~ $` prompt + **semibold** command in text colour; output muted. Always LTR (`direction: 'ltr'`) even in Arabic. Input row `vizo ~ $ [____]`. Hint "Try: help · contact · hire". |
| WhatsApp FAB | 56dp circle `#25d366`, white WhatsApp glyph, bottom, **on the end side** (right in EN, left in AR), above the tab bar. |
| Footer | logo + tagline, WhatsApp "Omar Tarek ↗" row, email row, © line, Privacy · Terms. |
| Theme switch | the site's "sky" switch (sun/moon knob, stars, cloud) — pill ≈ 64×32, 300 ms. Language switch: pill with "EN"/"AR" knob. |
| Motion | ≤300 ms; entrance = fade + 24–50 px rise (site uses scroll-reveal, 1 s staggered 500 ms steps → use shorter 300 ms/60 ms stagger on mobile). Honour reduce-motion (`useReducedMotion`). |
| Icons | Inline SVG (react-native-svg) — Lucide-style 24px stroke 1.75, `currentColor`. Chevrons/arrows that imply direction **flip in RTL**. Don't mirror logos, media controls, the terminal. |

Copy: the website's own words live in `packages/shared/src/i18n/{en,ar}/site.json` — reuse verbatim; don't paraphrase.

Live site facts worth knowing: it already has a real portfolio (Anees, Doha Datebook, PartScout, Dayslip, SkillSignal, Bozo + an explainer video + a 10-slide deck) and PageSpeed scores. The plan's "portfolio empty state" is therefore **not needed** — show the real work (data in `content.ts`, text in `site:work.*`).

## 2. Repo map

```
vizo-app/
├─ packages/shared/      @vizo/shared — Zod schemas, VizoApi + http client, tokens, content, demo data, i18n JSON, logic
├─ apps/mobile/          Expo SDK 58 (RN 0.88, React 19.3, New Arch, Hermes), Expo Router, TS strict, alias @/ → src/
├─ apps/api/             Fastify + Zod + Mongo (+ in-memory store), Socket.IO, jobs, admin CLI
├─ infra/                docker-compose, Caddyfile, .env.example
└─ docs/
```

Mobile layout:

```
apps/mobile/
  app/                      thin Expo Router files: `export { default } from '@/features/x/YScreen'` (+ route options)
  src/theme/                ThemeProvider · useTheme · useStyles          (kernel, done)
  src/i18n/                 bootI18n · setLanguage · reloadApp · useFmt   (kernel, done)
  src/lib/                  storage · prefs (kernel, done) · api · demoApi · session · queries · queryClient · outbox · network · upload · links · haptics · routes · push · realtime
  src/ui/                   design-system components (§4)
  src/features/<feature>/   screens + feature hooks/components
  src/providers/            AppProviders
```

## 3. Contracts you code against (already written — read them)

* **`@vizo/shared`** (`packages/shared/src`): `schemas.ts` (all entities + request bodies), `api.ts` (`VizoApi`, `ApiError`, `createHttpApi`, socket event types), `logic.ts` (`summarize`, `isWaitingOnClient`, `canClientReview`, `milestoneLabelKey`, `parseMentions`…), `content.ts`, `whatsapp.ts` (`waUrl`, `briefMessage`), `demo.ts` (`demoData`, code `BAKE24`), `tokens.ts`.
* **Kernel**: `useTheme()` → `{name, c, f, lang, rtl, mode}`; `useStyles(makeStyles)` with a **module-level** `makeStyles = (t: Theme) => ({...})`; `useTranslation('ns')` (typed keys, English JSON is the source); `useFmt()` → `num/date/time/ago/pct/clock/bytes` honouring the digits setting; `usePrefs`.
* **Data layer** (`src/lib`, built by foundation — signatures are fixed):
  ```ts
  useApi(): VizoApi                       // http client if EXPO_PUBLIC_API_URL else offline demo adapter
  isDemo: boolean
  // session.ts — linked projects; tokens live in SecureStore (web: localStorage fallback)
  useSession(): { projects: LinkedProject[]; activeId: string|null; hydrated: boolean }
  session.link(r: LinkResult): Promise<void>; session.unlink(id): Promise<void>; session.setActive(id): void
  useActiveProject(): LinkedProject | null          // LinkedProject = { id, code, title, kind }
  getToken(projectId): Promise<string|null>
  // queries.ts — keys + read hooks (staleTime 30 s, persisted to storage for offline reads)
  qk.overview(id) | qk.tasks(id) | qk.files(id) | qk.activity(id, type?) | qk.messages(id, thread?) | qk.prefs(id)
  useOverview(id) useTasks(id) useFiles(id) useActivity(id, type?) useMessages(id, thread?) useNotifPrefs(id)
  // outbox.ts — persisted offline queue. Every queued job carries an idempotency key → retries never duplicate.
  outbox.register(kind, handler(payload, job)); outbox.enqueue(kind, payload, id?): Promise<string>; outbox.flush()
  useOutbox(kind?): Job[]            // pending jobs → render "Pending" chips
  // other
  useOnline(): boolean               // network.ts
  pickFiles(opts): Promise<...>; uploadPicked(api, file, purpose, projectId?, onProgress?): Promise<FileRef>   // upload.ts, validates type+size (10 MB, 3 files)
  openExternal(url) openWhatsApp(text?) openMail(subject?) openCall()      // links.ts — allow-listed schemes only; WhatsApp falls back to email
  haptics.tap() haptics.success()    // no-ops where unsupported
  routes.brief({service?}) routes.service(slug) routes.project(id) routes.task(id, taskId) routes.thread(id, kind, threadId) routes.file(id, fileId) routes.settings() routes.about()
  ensurePushPermission(): Promise<'granted'|'denied'|'unavailable'>        // push.ts (owner: projects)
  useRealtime(projectId): void       // realtime.ts (owner: chat) — Socket.IO → invalidates/patches queries
  ```
* **Backend**: `docs/API.md` (written by the API workstream) — routes are the ones `createHttpApi` calls.

## 4. UI kit (`src/ui`, owner: ui-kit) — import from `@/ui`

`Screen` · `Text` (variants: hero, title, h2, h3, body, small, xs, label, mono; props `muted`, `color`) · `GradientTitle` · `Button` (variants primary|secondary|ghost|accent|danger|whatsapp; `icon`, `loading`, `fullWidth`) · `Chip` · `Card` · `Field` · `Icon` · `Logo` · `AppHeader` · `ThemeSwitch` · `LangSwitch` · `WhatsAppFab` · `Terminal` (presentational) · `ProgressRing` · `ProgressBar` · `SegmentedControl` · `StatusChip` (icon + text, never colour alone) · `Badge` · `EmptyState` · `ErrorState` · `Skeleton` · `OfflineBanner` · `Sheet` · `Reveal` (staggered entrance) · `Touchable` (haptic + 48dp min) · `Divider` · `SectionHeader` · `Avatar` · `toast`/`useToast`. **Phase-2 agents may ADD new files under `src/ui/` (new names only) but must not edit existing ones.**

## 5. Rules by topic

**RTL.** Only logical props: `marginStart/End`, `paddingStart/End`, `start/end`, `borderStartWidth`, `textAlign: 'auto'|'center'` (never `'left'/'right'`), `flexDirection: 'row'` (auto-flips). Directional icons use `Icon` with `flip` (auto in RTL). No `left:`/`right:` anywhere (`start:`/`end:` only). Numbers/codes/URLs/emails inside Arabic text: wrap with `‎`/`<Text style={{writingDirection:'ltr'}}>`.

**i18n.** `useTranslation('<ns>')`; keys live in your namespace JSON only (`src/i18n/{en,ar}/<ns>.json` under `packages/shared`). English first, then **natural Arabic** (not word-for-word; Qatari-friendly Modern Standard Arabic; match the tone of `site.json`). Same keys in both (a test enforces parity). Plurals: English `_one/_other`; Arabic `_zero/_one/_two/_few/_many/_other`. No string concatenation for sentences — use interpolation. Never hard-code user-visible text.

**Accessibility.** Targets ≥48dp (`Touchable`); every icon-only control has `accessibilityLabel`; roles/states (`accessibilityRole`, `accessibilityState={{selected, disabled, busy}}`); status never by colour alone (icon + text); progress announces "Step 3 of 6, Design, in progress" (`common:a11y.stepOf`); lists use `accessibilityRole="list"` where helpful; layouts must survive **200 % font scale** (no fixed heights on text containers, allow wrapping); focus order follows reading order in both directions; animations off under reduce-motion; contrast ≥ WCAG AA in both themes.

**Performance (budget in the plan §8).** Lists → `@shopify/flash-list` (stable `keyExtractor`, memoised row components, no inline closures per row); chat uses an inverted list with 50-item pages; images via `expo-image` (explicit size, `contentFit`, `recyclingKey`, `transition≤200`); animate with Reanimated worklets (UI thread); no work at module top-level except constants; lazy-load heavy screens; `useStyles` factories at module scope; avoid re-render storms (select slices from zustand: `usePrefs(s => s.mode)`). Optimistic UI for sends/moves/reactions.

**Security.** Project tokens only in SecureStore (via `session`), never AsyncStorage/logs. No PII or tokens in logs/analytics/error text. Validate everything that enters from outside: deep-link/`code` params (`isProjectCode`), route params, picked files (type+size), server data you render as links (`openExternal` allow-list: `https:`, `mailto:`, `tel:`, `wa.me`). No `eval`, no `dangerouslySetInnerHTML`, no WebView. No secrets in `EXPO_PUBLIC_*`. Rate-limit friendly UX (disable buttons while pending). Errors shown to users are our own i18n strings, never raw server text.

**Offline & data.** Reads come from the persisted Query cache first; show a gentle `OfflineBanner` (never a blocking error); mutations that must not be lost (brief, request, chat message) go through the **outbox** with an idempotency key and show a "Pending" chip; optimistic updates patch `qk.*` caches and roll back on non-retryable errors.

**Tests.** `jest-expo` + `@testing-library/react-native` for the app (pure logic preferred); one small test per non-trivial unit. Name `*.test.ts(x)` beside the code.

## 6. Ownership

| Owner | Owns |
|---|---|
| **kernel** (done) | `src/theme`, `src/i18n`, `src/lib/{storage,prefs}.ts`, `packages/shared/*` |
| **foundation** | configs (`app.config.ts`, `babel/metro/jest`), `assets/`, `scripts/`, `src/lib/*` (rest, incl. stubs for push/realtime), `src/providers`, `app/_layout.tsx`, `app/index.tsx`, `+not-found`, placeholder route files + placeholder feature screens |
| **ui-kit** | `src/ui/*`, `app/(tabs)/_layout.tsx`, `app/onboarding.tsx` + `src/features/onboarding`, `app/settings.tsx` + `src/features/settings`; i18n ns `settings`, `onboarding` |
| **home** | `src/features/{home,services,contact,about}`, routes `(tabs)/index|services|contact`, `services/[slug]`, `about`; ns `home`, `services`, `contact` |
| **brief** | `src/features/brief`, `app/brief.tsx`; ns `brief` |
| **projects** | `src/features/projects`, `src/lib/push.ts`, routes `(tabs)/projects/_layout|index|files|activity`, `p/[code]`; ns `projects` |
| **tasks** | `src/features/tasks` (incl. `WaitingOnMeCard`), routes `(tabs)/projects/tasks`, `project/[id]/task/[taskId]`; ns `tasks` |
| **chat** | `src/features/chat` (channel, threads, reactions, file viewer + pinned feedback), `src/lib/realtime.ts`, routes `(tabs)/projects/chat`, `project/[id]/thread/[kind]/[threadId]`, `project/[id]/file/[fileId]`; ns `chat` |

> **Route errata (binding):** the five project top tabs live INSIDE the Projects bottom tab (bottom bar stays visible) and act on the *active project* from session state (`useActiveProject`) - no id in their URLs. `routes.project()/tasks(filter?)/chat()/files()/activity()` take no id. Detail screens (`task`, `thread`, `file`) are root-stack routes under `app/project/[id]/...` and DO carry the project id.
| **api** | `apps/api/*`, `infra/*`, `docs/API.md` |

Cross-feature imports are allowed only for the contracts above (`WaitingOnMeCard({projectId})` from tasks, `useRealtime`, `ensurePushPermission`).

## 7. Report format (what every agent returns)

`summary` (≤6 lines) · `filesCreated` · `deviations` (from this guide/the plan, with why) · `requests` (changes needed in files you don't own) · `needsDeps` · `openItems` (honest list of what's unfinished or unverified) · `verification` (what you ran and the result).
