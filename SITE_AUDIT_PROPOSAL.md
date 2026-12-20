# Vizo site: audit and proposed edits

Status: **proposal only. Nothing in the site has been changed.** Tell me which items to do (all, or by number) and I will implement, test and deploy them.

Method, and what I could not do:
- I read the auth, session, server-action, upload, proxy and header code, ran `npm audit` (0 known vulnerabilities in production dependencies), ran `knip` for dead code, and measured the build and the home page.
- There is no skill called "ponytail" installed. In this repo `ponytail:` is only a comment convention for deliberate shortcuts. I did the redundancy pass by hand and with `knip`. The only installed security-related skill is `engineering:code-review`, so the security review below is my own, in that style.
- I cannot reach the live site's Vercel settings, so anything that lives in the dashboard is marked **(you)**.

Effort: S = under 30 minutes, M = a few hours, L = a day or more.

---

## 1. Security

| # | Finding | Risk | Proposed fix | Effort |
|---|---------|------|--------------|--------|
| S1 | **No real Content-Security-Policy.** Only `frame-ancestors` is set. A cross-site-scripting bug anywhere would run freely. | Medium | Add a script/style/img/connect policy. The inline theme script and JSON-LD need a nonce, so ship it as `Content-Security-Policy-Report-Only` first, then enforce. | M |
| S2 | **No HSTS header** set by the app. | Low (Vercel adds one on its domains, but not guaranteed on all) | Add `Strict-Transport-Security: max-age=63072000; includeSubDomains`. | S |
| S3 | **Login cap is per visitor and email.** An attacker who rotates IP addresses can keep guessing one account's password. | Medium | Add a second cap per email alone (for example 30 tries per hour), plus a short lock message. | S |
| S4 | **Login timing leaks which emails exist.** Unknown emails skip the slow password hash, so they answer faster. | Low | Always run one hash comparison, against a dummy hash, when the email is unknown. | S |
| S5 | **Session key is derived from `DATABASE_URL`.** Anyone who gets the database URL can forge an admin cookie, and rotating the database password logs everyone out. | Medium | Add a separate `SESSION_SECRET` environment variable **(you)** and use it for signing. Fall back to the old key for 30 days so nobody is signed out. | S |
| S6 | **Sessions cannot be revoked.** Logging out only deletes the browser cookie. A stolen cookie stays valid for 30 days. There is no password change or reset. | Medium | Store a per-user `session_version` and put it in the cookie. A change-password page and "sign out everywhere" bump it. | M |
| S7 | **The first account to register becomes the admin.** If the users table were ever emptied or recreated, the next visitor would own the site. | Low now, severe if it happens | Read an `ADMIN_EMAIL` setting **(you)** and give admin only to that address. | S |
| S8 | **Visitor uploads are capped by the number of leads, not uploads.** A bot can fill your Blob storage without sending a lead. BotID now blocks most bots. | Low after BotID | Count uploads per hour per visitor and cap them. Delete uploads with no matching lead after a day. | M |
| S9 | **Customer files are public by URL.** The links have a random suffix and are hard to guess, but anyone holding one can open it. | Low | Acceptable for now. Say so in the privacy text (see copy edit C15), or move to private blobs served through a signed route later. | L |
| S10 | **The public structured data on the home page includes a phone number.** | Privacy | Your call. It is the studio number, but you earlier asked for personal details to read "Vizo". Option: remove the `telephone` field. | S |
| S11 | **Privacy text does not mention BotID**, which now runs a small check script in the browser. | Compliance | Add one sentence (copy edit C14). | S |
| S12 | Passwords need only 8 characters. | Low | Raise to 10 and reject the 1,000 most common passwords. | S |

Checked and fine: all SQL uses parameterised queries; ownership checks exist on every portal action (clients only touch their own projects, admin-only actions call `admin()`); uploaded types exclude SVG; session cookie is `httpOnly`, `sameSite=lax`, `secure`; rich-text fields go through a sanitiser; the JSON-LD escapes `<`; server actions are same-origin protected by Next; no secrets in the code.

---

## 2. Redundancy and tidy-up

| # | Finding | Proposed fix | Effort |
|---|---------|--------------|--------|
| R1 | **The `projects/` folder (49 MB) is shipped to Vercel with every deploy** and the site never imports it. It is the source of Lusail, PartScout, Dayslip, Bozo and SkillSignal. It also explains why five other Vercel projects fail on every push, and it is most of the 5.3 GB deployment storage you asked about. | Add a `.vercelignore` with `projects/`. Better long-term: move those five projects into their own repositories. | S |
| R2 | `knip` lists 193 unused files and many unused exports. All the files are inside `projects/` (not the site) or `public/fonts/*.css` (loaded dynamically by the template demos, so they are used). The site's own `src/` has no dead files. | Nothing to delete in `src/`. After R1, `knip` goes quiet on `projects/`. | none |
| R3 | About 70 exported types and constants in `src/blocks` and `src/schemas` are never imported elsewhere. | Remove the `export` keyword from those. No behaviour change. Low value; do it only if you want a clean report. | S |
| R4 | `OmarBio.tsx` still carries a personal name, though it only animates paragraphs. | Rename to `SlideParagraph.tsx`. | S |
| R5 | Two heavy video copies (`showcase-explainer.mp4` 8.7 MB and `.webm` 11 MB) for one clip. | Recompress to about 2-3 MB each (H.264 and VP9, 720p). | S |
| R6 | `NEXT_PUBLIC_APP_URL` is not set, so the canonical and share links still show the old address. | Set it to your new domain **(you)**, then redeploy. | S |

---

## 3. Performance

| # | Finding | Proposed fix | Effort |
|---|---------|--------------|--------|
| P1 | Deployment size (see R1). | `.vercelignore`. | S |
| P2 | **The About-card font (Urbanist) is downloaded on every page**, though only About uses it. | Move it to the About page, or set it not to preload. | S |
| P3 | Site pictures (`showcase/*.jpg`, `home/*`) are plain `<img>` files, not run through Next's image optimiser, so phones download full 1440 px JPEGs. | Use `next/image` (AVIF or WebP at the right size). Saves roughly 40-60% on the work cards. | M |
| P4 | The home page HTML is 271 KB uncompressed, mainly because every manifesto word is its own `<span>` with inline style. | Keep the per-word effect but drive it from a small stylesheet instead of inline styles. Halves the HTML. | S |
| P5 | Six Latin font files and the Arabic fonts load across the site. | Subset Poppins to the three weights actually used (400, 500, 600). | S |
| P6 | The three showcase carousels load all slides eagerly on Services. | Lazy-load slides past the first two. | S |
| P7 | I could not run PageSpeed on the live site from here. | Re-run it after these changes **(you)** and send me the report. | S |

---

## 4. User experience

| # | Finding | Proposed fix | Effort |
|---|---------|--------------|--------|
| U1 | **Pricing describes a self-serve product** ("build and preview for free, pay when you publish or export"), but the site sells custom studio work. The two messages conflict, and the PayPal buttons are disabled placeholders. | **Your decision.** Either (a) reword pricing as "starting prices for studio work, final quote after your brief" and drop the PayPal buttons, or (b) keep it and launch the self-serve flow. I recommend (a). | S |
| U2 | Disabled "Pay with PayPal / Payments open soon" buttons look unfinished. | Hide until payments exist (follows U1). | S |
| U3 | Header navigation is tight at 800 px in Arabic. | Collapse to the menu below 900 px. | S |
| U4 | The chapter rail and custom cursor only show on wide screens; on laptops under 1280 px the home page has no orientation aid. | Show the rail from 1024 px, with the counter only. | S |
| U5 | The request form asks for a lot (budget, deadline, files) for a first contact. | Offer a short path first (name, contact, what you need), with the rest optional. | M |
| U6 | No confirmation email or status after sending a request; visitors only see "Thank you". | Show what happens next ("we reply within X"), but only with a response time you can keep. | S |
| U7 | `Request a project` goes to `/services#work`, which first shows a grid of categories. One extra step for a high-intent click. | Link straight to the request form, with the service preselected where known. | S |
| U8 | The Android download goes straight to a file. | Add a short line with the version and size before the download. | S |

---

## 5. Making it look less like a template ("AI slop")

These are design judgements; tell me which you agree with.

| # | Observation | Proposed change |
|---|-------------|-----------------|
| D1 | The **blue-to-violet gradient** (glows, the "New" aura, desert, tags) is the most common generic look right now. | Keep one brand blue, use warm neutral and black or white for the rest. Keep the gradient only on the logo and one hero moment. |
| D2 | **Every section starts with the same numbered pill** ("02 WHO WE ARE", "03 WHAT WE MAKE"). | Keep numbering on the home page only, drop the pill outline, and set it as plain small text. |
| D3 | **Identical card grids** (3 cards, then 4 cards, then 3 notes) on About and Pricing. | One strong feature (a big statement or a single large image) in place of two of the grids. |
| D4 | **Filler statistics**: "2 languages, 3 crafts, 100 speed". Two of these are not achievements. | Replace with something specific you can prove (for example "8 live sites in Recent work") or remove. |
| D5 | Glow, ping dot and aura on the "New" project. | Replace with a plain "New" tag. Let the Lusail screenshot carry it. |
| D6 | Everything is centred and symmetrical. | Left-align body copy; use asymmetry on the large headings as the about page now does. |
| D7 | Corners are very round everywhere (40 px). | Keep 40 px on cards you asked for, but use a smaller radius on buttons and inputs so the shapes don't all match. |

---

## 6. Copy: current and proposed wording

Voice: plain, specific, first-person plural. No "exceptional", "polished", "professional", "boldly". Claims only where they are true. Arabic follows the same edits once you approve the English; I will write it with the same tone and send the Arabic for your review before it goes live.

Marked **(yours)** are lines you wrote or chose. I will not change them unless you say so.

| # | Where | Now | Proposed |
|---|-------|-----|----------|
| C1 | Hero slogan **(yours)** | Your Brand, Boldly Envisioned | keep |
| C2 | Hero tagline **(yours)** | We create exceptional services that give your business a strong identity | We design websites, videos and presentations that give your business a clear identity. |
| C3 | Search description | {app} creates professional, beautifully designed websites, videos and presentations that load fast and get results. Request your project online. | Vizo is a Doha studio that designs bilingual websites, explainer videos and presentations. Tell us about your project and get a quote. |
| C4 | Services meta | See {app}'s recent work, from websites and web apps to videos and presentations, plus how fast the sites load and how a project runs. | Selected websites, videos and presentations from Vizo, how fast they load, and how a project runs from brief to launch. |
| C5 | About meta | Meet the {app} team: professional bilingual websites and web apps, explainer videos and presentations that look polished and load fast. | Meet Vizo, a small team of developers and designers in Doha making bilingual websites, videos and presentations. |
| C6 | About, paragraph 1 | {app} is a team of developers and designers based in Doha, Qatar. We design and build professional bilingual websites and web apps, from focused landing pages to interactive 3D tours and online tools. | Vizo is a small team of developers and designers in Doha. We design and build websites and web apps, from single-page launches to interactive 3D tours. |
| C7 | About, paragraph 2 | We also produce explainer videos and presentations, so a business can get its website, its story and its pitch from one team that understands both English and Arabic audiences. | We also make explainer videos and presentation decks, so your site, your story and your pitch come from one team that works in both English and Arabic. |
| C8 | About: websites | Custom websites and web apps built with modern tools, fully bilingual with proper right-to-left Arabic, and set up so you can run them easily. | Websites and web apps built around your brand, in English and Arabic with true right-to-left layouts, and simple enough to run yourself. |
| C9 | About: videos | Animated explainers and short videos that make a product or an idea clear in about a minute. | Short animated explainers that put a product or an idea across in about a minute. |
| C10 | About: presentations | Clean, on-brand slide decks for pitches, reports and events, ready to present or share. | On-brand slide decks for pitches, reports and events, ready to present or send. |
| C11 | About: how we work | Every project is planned in English and Arabic, with right-to-left layouts built in, not a translation added at the end. / We test speed, phones and accessibility before launch, so your site loads quickly and works for everyone. / You follow your project in the client portal: milestones, progress and messages in one place. / We stay available for changes, updates and new features once your project is live. | We plan every project in English and Arabic from the first sketch. Right-to-left is part of the design, not a translation added at the end. / We check speed, mobile and accessibility before launch, so the site loads quickly and works for everyone. / Follow your project in the client portal: milestones, progress and messages in one place. / After launch we are still here for changes, updates and new features. |
| C12 | About + home call to action | Tell us about your project and we'll reply with ideas and a quote. / Tell us what you need and we'll reply with ideas and a quote. No account needed. | Tell us about your project. We'll reply with ideas and a quote. / Tell us what you need and we'll reply with ideas and a quote. No account required. |
| C13 | Three steps | Request your project in the client portal with your idea, your goal and any examples you like. / We design and build a polished first version for you, quickly. / We adjust it together, then you get your live website or the final video. | Send us your idea, your goal and any references you like, through the client portal. / We design and build a first version and show it to you early. / We refine it together, then hand over your live website or final video. |
| C14 | Privacy, 4 paragraphs | {app} only collects what you choose to share: your name and email when you create an account, the name, contact and message you send with the request form, and the project details, files and messages you send through the portal or by WhatsApp or email. / We use this information to reply to you and deliver your project, and for nothing else. We do not sell personal data, and this website uses no advertising trackers or third-party cookies. Signing in to the client portal sets one cookie that keeps you signed in. Passwords are stored only in scrambled (hashed) form. / We count visits (pages viewed, country and device type) with privacy-friendly analytics. It uses no cookies and does not identify you. / To have your account and information deleted, send a message on WhatsApp. | Vizo collects only what you give us: your name and email when you create an account; the name, contact and message you send with the request form; and the project details, files and messages you send through the portal, WhatsApp or email. / We use it to reply and deliver your project, and for nothing else. We do not sell personal data, and the site has no advertising trackers or third-party cookies. Signing in sets one cookie that keeps you signed in. Passwords are stored only as salted hashes. / We count visits (pages viewed, country, device type) with privacy-friendly analytics that set no cookies and do not identify you. To block automated abuse, sign-in and forms run Vercel BotID, a check that works in the background without asking you to solve anything. / Files you upload are stored on Vercel Blob and are reachable only by their private link. To have your account and data deleted, message us on WhatsApp. |
| C15 | Terms | Work is delivered as agreed in our chat, including the price and the timeline. / You own the final websites and videos once the project is paid for. You are responsible for the content and materials you send us. / {app} may show finished work in its showcase unless you ask us not to. Questions? Message on WhatsApp. | We deliver the work as agreed in our chat, including the price and the timeline. / You own the final websites and videos once the project is paid for. You are responsible for the content and materials you send us. / Vizo may show finished work in its showcase unless you ask us not to. Questions? Message us on WhatsApp. |
| C16 | PageSpeed subtitle | This site, tested with Google PageSpeed Insights on desktop: full marks in every category. | This site, scored by Google PageSpeed Insights on desktop: 100 in all four categories. |
| C17 | Pricing subtitle and notes | Building and previewing are free. You pay once, per product, when you publish or export. No monthly or yearly plans. / Design and preview as much as you like. Nothing is charged until you publish or export. / One price for each presentation, video or website. There are no monthly or yearly plans. / Not sure which one you need? Tell us about your project and we will point you the right way. | Depends on U1. If studio pricing (recommended): "Starting prices for work done by our team, paid once per product. No subscriptions. Your final quote comes after we read your brief." / "Free to start: send your brief and we reply with ideas and a quote before you pay anything." / "One price per presentation, video or website. No monthly or yearly plans." / "Not sure which one you need? Tell us about your project and we'll point you the right way." |
| C18 | Request form | What is it for, and what do you already have (logo, text, examples)? / Thank you. We got your request and will reply soon. / We can't take more requests right now. Please message us on WhatsApp. | What is it for, and what do you already have (logo, copy, references)? / Thanks, we have your request and will reply soon. / We can't take more requests through the site right now. Please message us on WhatsApp. |
| C19 | Terminal (Services page) | The {app} team: we build websites, web apps, videos and presentations. / Press "Request a project" above, and you will get ideas and a quote. | The Vizo team: websites, web apps, videos and presentations. / Use "Request a project" above and we'll reply with ideas and a quote. |
| C20 | Home manifesto | We are {app}, a team of developers and designers in Doha. We build *websites*, *videos* and *presentations* that speak English and Arabic, and look like your brand from day one. | We are Vizo, a team of developers and designers in Doha. We build *websites*, *videos* and *presentations* in English and Arabic that look like your brand from the first day. |
| C21 | Lusail | A 3D tour of the twin towers in Lusail, Qatar. Scroll from the street through the lobby doors and walk the furnished rooms at eye level, open any floor plan, orbit the towers and search every room in both towers, then finish with the project details and a photo gallery. In English and Arabic. | A 3D walkthrough of the Lusail Marina twin towers. Move from the street through the lobby into furnished rooms, open any floor plan, orbit the towers and search every room. English and Arabic. |
| C22 | Doha Skyline | An interactive tour of 13 landmarks along the Doha and Lusail waterfront. Fly through the city at golden hour, sunset or night, step inside a tower, pick a floor and walk its rooms, and compare building heights side by side. Arabic and English. | An interactive tour of 13 landmarks on the Doha and Lusail waterfront. See the skyline at golden hour, sunset or night, step inside a tower and compare building heights. English and Arabic. |
| C23 | Anees | A learning platform that feels like a game: short lesson reels in a swipe feed, quizzes that earn XP, a 50-level adventure map with boss battles, practice worksheets and a studio for teachers. Arabic and English, light and dark. | A learning platform built like a game: short lesson reels, quizzes that earn XP, a 50-level map with boss battles, worksheets and a studio for teachers. English and Arabic, light and dark. |
| C24 | Datebook | A live city events calendar. Events update automatically from a live feed, on the web and in an Android app. | A live events calendar for the city, updated automatically, on the web and as an Android app. |
| C25 | PartScout | Helps first-time builders choose PC parts. Compare processors, graphics cards, RAM, SSDs, cases and laptops side by side with plain-English notes, check that parts fit together, see prices in 8 currencies, and build the PC in 3D. | A guide for first-time PC builders. Compare parts side by side with plain-English notes, check they fit together, see prices in 8 currencies and preview the build in 3D. |
| C26 | Dayslip | A day planner that plans for you. Write everything on your mind in one brain dump and it becomes a schedule, reading days, times, lengths, #tags and ! for important. Finish your tasks and it prints a day receipt — tasks done, focus time and your streak — ready to style and print. | A day planner that writes the schedule for you. Put everything on your mind in one note; it reads days, times, lengths, #tags and ! for important. At the end of the day it prints a receipt: tasks done, focus time and your streak. |
| C27 | SkillSignal | A searchable radar of 1,000 AI agent skills published on GitHub. Browse by topic or ecosystem, sort by date or stars, follow new releases on a live activity chart, and bookmark the tools you use. | A searchable index of 1,000 AI agent skills published on GitHub. Browse by topic or ecosystem, sort by date or stars, follow new releases and bookmark the ones you use. |
| C28 | Bozo | A tiny pixel-art robot that lives on your desktop. He wanders, naps, chats with you, reads replies aloud and dances to your music. The website introduces him with animated sprites and a one-click Windows download. | A small pixel-art robot that lives on your desktop. He wanders, naps, chats, reads replies aloud and dances to your music. The site introduces him with animated sprites and a one-click Windows download. |

---

## 7. Suggested order, if you approve everything

1. **Quick wins (about 1 hour):** R1, P2, S2, S3, S4, S7, R4, C-edits in section 6.
2. **Security hardening:** S1 (report-only CSP), S5, S6, S8, S12.
3. **Performance:** P3, P4, P5, P6, R5.
4. **UX and design:** U1-U8 and D1-D7, after you choose a direction on U1, D1 and D4.
5. **Your own steps in Vercel:** set `NEXT_PUBLIC_APP_URL` and `SESSION_SECRET` and `ADMIN_EMAIL`; re-run PageSpeed.

Each step is its own commit, tested in English and Arabic, light and dark, and deployed.
