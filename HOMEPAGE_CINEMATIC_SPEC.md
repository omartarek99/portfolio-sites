# Vizo Homepage: Cinematic Long-Scroll Spec

Scope: **the home page only** (`src/app/(platform)/(marketing)/page.tsx`). Services, Pricing, About, Portal and the rest stay exactly as they are.
Reference: the Behance case study "Aerhaus: The Future Is Modular". I could not open that page from my environment, so this spec follows the pattern that kind of site is known for (one continuous story, scroll-driven reveals, huge type, full-bleed visuals, numbered chapters). Send me screenshots of the specific moments you like and I will tighten the spec to match.

---

## 0. Design principles

1. **One story, top to bottom.** The page reads like a film with chapters: Hook, Promise, Proof, Process, Work, Offer, Close.
2. **Scroll is the director.** Motion is tied to scroll position (pin, scrub, reveal), not to timers.
3. **Huge type, tiny chrome.** Display headlines at 10-18vw, almost no borders or boxes, lots of empty space.
4. **Real content only.** No invented numbers, logos, testimonials or clients. Use only facts we already have: 2 languages, 3 crafts, PageSpeed 100, the real projects in `featured.tsx`, the real prices.
5. **Keep the identity.** Same fonts (Anton titles, Poppins UI, PT Sans text, Almarai/Noto Arabic), same gradient colours, same light and dark themes.
6. **Keep the score.** The site advertises PageSpeed 100. Every element below has a performance rule (section 9). If an effect threatens the score, it is cut or simplified.

---

## 1. Page structure (top to bottom)

| # | Chapter | Height | Purpose |
|---|---------|--------|---------|
| 0 | Header (existing) | fixed | Logo, nav, theme and language switches. Becomes transparent over the hero. |
| 1 | **Hero film** | 100svh, pinned for ~200svh | Hook. Slogan "Your Brand, Boldly Envisioned" |
| 2 | **Manifesto** | ~150svh | One big statement that fills in word by word on scroll |
| 3 | **Three crafts (horizontal story)** | ~300svh pinned | Websites, Videos, Slides as three full-screen panels |
| 4 | **Proof strip** | ~100svh | PageSpeed 100 x4 and the real facts, as giant counters |
| 5 | **Work gallery** | ~400svh | Featured projects as stacked, full-bleed cards |
| 6 | **Process timeline** | ~250svh | 4 steps drawn along a vertical line |
| 7 | **Pricing teaser** | ~100svh | The three real prices, "Starts at" wording |
| 8 | **Closing scene** | 100svh | Big call to action + Android download |
| 9 | Footer (existing) | auto | Unchanged |

Total roughly 12-14 screens of scroll. Keep the existing glowing Lusail spotlight card: it moves into chapter 5 as the first work card (see 5.3).

---

## 2. Global elements

### 2.1 Scroll progress rail
- Thin 2px line fixed on the inline-end edge of the viewport (left edge in Arabic) that fills as you scroll.
- Small chapter labels beside it ("01 Intro", "02 Crafts"...) that appear on hover only.
- Gradient uses `--vz-title-start`/`--vz-title-end` so it works in light and dark.

### 2.2 Chapter counter
- Fixed small label at the bottom corner: `03 / 07` that updates as each chapter takes over.
- Numerals use Anton. In Arabic use Arabic-Indic digits (the site already localises numbers; keep consistent).

### 2.3 Smooth scrolling
- Lenis (about 3 KB) or native `scroll-behavior` plus CSS scroll-driven animation.
- **Recommendation:** start with native CSS `animation-timeline: view()` / `scroll()` for reveals (zero JS), fall back to a tiny IntersectionObserver where unsupported. Add Lenis only if the pinned sections feel jerky.
- Never hijack the scroll wheel speed on touch devices.

### 2.4 Custom cursor (desktop only, optional)
- Small dot that grows to a ring with the text "View" over work cards and "Drag" over the horizontal story.
- Disabled on touch and when `prefers-reduced-motion`.

### 2.5 Grain and vignette overlay
- A very faint film-grain PNG/SVG noise (opacity 3-5%) and soft edge vignette over the hero and closing scene only, for the cinematic feel. Static image, no canvas.

### 2.6 Section transitions
- Each chapter ends with a hard cut or a mask wipe: the next section slides up over the previous one (`position: sticky` + z-index stacking) while the previous scales to 0.94 and dims. This is the "stacked cards" feel and costs no JS.

---

## 3. Chapter details

### Chapter 1: Hero film
**Goal:** a cinematic first impression that still shows the slogan and the CTA within one second.

Elements:
- **Background layer:** slow-moving abstract gradient mesh in the brand blue/violet (pure CSS radial gradients animated with `transform`, or a short looping WebM under 400 KB with a gradient poster that is the LCP image). No autoplay audio.
- **Slogan:** "Your Brand, Boldly Envisioned" in `.vz-title`, sized `clamp(3.5rem, 13vw, 12rem)`, split into lines. Each line rises from a mask (`overflow: hidden`, `translateY(110%) -> 0`) on load, staggered 80 ms.
- **Tagline:** the existing line "We create exceptional services that give your business a strong identity" fades in after the slogan.
- **Scroll-scrub:** as the user scrolls through the 200svh pin, the slogan scales up slightly (1 -> 1.15), the background parallaxes (translateY -10%), and the text fades out, handing over to the manifesto.
- **Scroll cue:** small animated mouse/arrow plus the word "Scroll" at the bottom centre.
- **Profile icon:** the existing round profile button stays top-end.
- **Primary CTA:** the existing "Request a project" button below the tagline (keep one only).
- **Mobile:** no video, gradient only, slogan at 15vw, no pin (plain 100svh).

### Chapter 2: Manifesto
- One paragraph of 25-35 words in giant type (6-8vw), colour `fg` at 20% opacity.
- Words light up to full opacity one by one as the section scrolls (scroll-driven opacity per word).
- Copy must be real and from the brand voice ("we"). Draft (editable):
  "We are Vizo, a team of developers and designers in Doha. We build websites, videos and presentations that speak English and Arabic, and look like your brand from day one."
- Two or three key words (e.g. "websites", "videos", "presentations") get the brand gradient.
- Arabic version needs its own copy in `ar/marketing.json` with the same word-by-word mechanic (works per word, so RTL is fine).

### Chapter 3: Three crafts (pinned horizontal story)
- Section pins for ~300svh; vertical scroll moves a horizontal track of three panels (Websites, Videos, Slides). In RTL the track moves the opposite direction.
- Each panel is full-viewport:
  - Giant numeral `01` / `02` / `03` in outline text (`-webkit-text-stroke`), behind.
  - Title in `.vz-title` (reuse `about.what.items.*.title`).
  - One-sentence body (reuse existing text).
  - A visual: a device-style frame (browser window / video frame / slide frame) drawn with CSS, containing a real screenshot from `public/` if available. Do not invent mockups of fake clients.
- Progress dots under the track.
- **Mobile fallback:** stack the three panels vertically, no pin.

### Chapter 4: Proof strip
- Four giant counters in a row: **100 100 100 100** labelled Performance, Accessibility, Best Practices, SEO (the real PageSpeed report; keep the link to the report as "See the report").
- Numbers count up from 0 when they enter the viewport (1.2 s, ease-out). Respect reduced motion (show final value instantly).
- Below, three small facts already on the About page (2 languages, 3 crafts, 100 speed). Do **not** add any new statistic unless you give me the real figure.

### Chapter 5: Work gallery (stacked full-bleed cards)
- Each featured project (from `FEATURED` in `featured.tsx`) gets one near-full-screen card that sticks to the top while the next one slides over it (`position: sticky; top: 0`, each with a higher z-index and slight scale-down of the one underneath).
- Card contents: project name in `.vz-title`, category tag pill, one line description, "Open project" arrow button, and the project screenshot or gradient art on a large rounded frame (rounded-[2.5rem] to match the About cards).
- Number each card `01 / 08`.
- **5.3 Lusail:** keep it first with the existing "New" glow treatment (replaces the separate glowing spotlight card; one place only so there is no duplication).
- Hover (desktop): image zooms 1.04, cursor shows "View".
- The existing Websites carousel on the Services page stays untouched.

### Chapter 6: Process timeline
- Vertical line that draws itself (SVG path `stroke-dashoffset` bound to scroll).
- Four nodes on the line using the existing "How we work" items (bilingual, fast, clear, support). Each node's text slides in from alternating sides (inline-start/inline-end so it mirrors in Arabic).
- Large faded step numbers behind the text.

### Chapter 7: Pricing teaser
- Three oversized price lines, stacked, each revealing on scroll: "Presentation / Starts at QAR 100", "Video / Starts at QAR 200", "Whole website / Starts at QAR 500".
- Single button "See pricing" linking to `/pricing`. No payment UI here.

### Chapter 8: Closing scene
- Echo of the hero: same gradient mesh, calmer.
- Headline: "Let's build yours" (or the slogan again) at full width.
- Buttons: "Request a project" (primary) and the Android download (secondary, existing APK link).
- A "Back to top" circular button.

---

## 4. Motion system

| Token | Value |
|-------|-------|
| Ease (reveal) | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Ease (scrub) | linear (tied to scroll) |
| Duration (reveal) | 700-900 ms |
| Stagger | 60-90 ms |
| Reveal distance | 40px translateY + opacity |
| Parallax strength | 5-15% of element height |

Rules: animate only `transform` and `opacity`; never animate layout properties; one motion language across all chapters.

**Reduced motion:** under `prefers-reduced-motion: reduce`, remove pins, parallax, count-ups and word-by-word fades. Everything shows in its final state and the page becomes a normal scrolling page.

---

## 5. Typography

- Display: Anton `.vz-title` (slanted uppercase, existing). Arabic: Almarai (non-slanted, existing).
- Sizes: hero `clamp(3.5rem, 13vw, 12rem)`, chapter titles `clamp(2.5rem, 8vw, 7rem)`, body `1rem-1.25rem` PT Sans.
- Tight leading on display (0.9-1.0). Keep Arabic line-height looser (1.3) to avoid clipping marks.
- Outline numerals via `-webkit-text-stroke: 1.5px var(--vz-fg)` with transparent fill.

---

## 6. Colour and theme

- Reuse `--vz-bg`, `--vz-fg`, `--vz-title-start/end`. Add only: `--vz-glow` (brand blue/violet at low alpha) for gradients.
- **Light mode:** strong black on near-white, as you requested earlier. The mesh gradient is pastel; grain stays subtle.
- **Dark mode:** white titles, glow brighter, vignette stronger.
- Both themes must be checked on every chapter.

---

## 7. Bilingual / RTL requirements

- All new copy lives in `src/i18n/messages/{en,ar}/marketing.json` with identical keys (a test enforces this).
- Use logical CSS (`margin-inline-start`, `inset-inline-end`, `text-align: start`).
- Horizontal story, timeline and progress rail must mirror in Arabic.
- No uppercase or letter-spacing on Arabic text.

---

## 8. Components to build

```
src/components/marketing/home/
  HeroFilm.tsx          // chapter 1 (client for scrub, server for copy)
  Manifesto.tsx         // chapter 2, per-word reveal
  CraftsStory.tsx       // chapter 3, pinned horizontal track
  ProofStrip.tsx        // chapter 4, count-up
  WorkStack.tsx         // chapter 5, sticky stacked cards (data from FEATURED)
  ProcessLine.tsx       // chapter 6, SVG line draw
  PricingTeaser.tsx     // chapter 7 (reuses PRICES / i18n from Pricing.tsx)
  ClosingScene.tsx      // chapter 8
  ScrollRail.tsx        // 2.1 + 2.2
  Reveal.tsx            // reusable fade/slide wrapper
  useScrollProgress.ts  // tiny hook, rAF-throttled
```

Only the pieces that need scroll maths are client components; copy and layout stay server-rendered.

---

## 9. Performance and quality budget

- LCP element: hero slogan text (not a video). Poster/gradient must not delay it.
- JS added to home: **under 20 KB gzipped** (no GSAP unless justified; native CSS scroll-driven animations first).
- Video (if used): WebM + MP4 fallback, under 400 KB, `preload="none"` except the first frame poster, `muted playsinline loop`, desktop only.
- Images: `next/image`, AVIF/WebP, explicit sizes, lazy below the fold.
- No layout shift: every pinned or sticky section has a fixed height set in CSS.
- Re-run PageSpeed after build; target stays 100/100/100/100 on desktop and 90+ on mobile.
- Keyboard and screen readers: all content reachable without scrolling tricks, one `h1`, headings in order, focus visible, pins never trap focus.
- Test matrix: en/ar x light/dark x desktop (1440) / tablet (768) / mobile (390), plus reduced motion.

---

## 10. Content checklist (what I need from you)

1. Confirm the **manifesto** copy (English; I will write the Arabic).
2. Which **screenshots or visuals** to use for the Websites / Videos / Slides panels (or I use the existing project screenshots).
3. Whether you want a **hero video loop** (needs a file from you) or the gradient mesh only (my recommendation, lighter and faster).
4. Any **real stats or client logos** you want shown in the proof chapter. Without them it shows only the PageSpeed scores and the existing facts.
5. Keep or drop the **custom cursor** (desktop nicety).

---

## 11. Build order (suggested)

1. `Reveal` + motion tokens + reduced-motion handling
2. HeroFilm + ScrollRail
3. Manifesto
4. WorkStack (biggest visual win, data already exists)
5. CraftsStory
6. ProofStrip, ProcessLine, PricingTeaser
7. ClosingScene
8. Polish: grain, cursor, transitions, RTL and theme pass, PageSpeed pass

Each step ships as its own commit with the live deployment verified, as usual. The Android app is untouched until you say so.
