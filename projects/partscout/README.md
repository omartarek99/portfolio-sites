# PartScout

Compare PC parts and build your first PC in 3D. Made for first-time builders.

- **Compare**: processors, graphics cards, laptops, cases, SSDs and RAM side by side, with spec winners, value scores, starter picks, plain-English tips and 8 currencies.
- **3D Builder**: pick a CPU, cooler, motherboard, RAM, GPU, storage, PSU and case, and watch them go into a three.js case. It checks CPU socket, RAM type, board-to-case fit, GPU length and PSU wattage, and can auto-build a starter PC for a budget.

- **Compare to build**: every processor, graphics card, RAM, SSD and case card has a → Build button that puts the part straight into your 3D build; build slots have a ✕ to remove a part.
- **Share**: the builder's 🔗 Share button copies a link that rebuilds your exact PC for anyone (each part is a short fingerprint of its specs), and 📋 Copy list copies a plain-text parts list with prices.
- **Photos**: every part card and menu row shows a small photo (see below).

No build step and no backend: static files only (`index.html`, `photos.js`, `builder.js`, `photos/`).

## Run it

ES modules need a web server, so `file://` won't work:

```sh
python -m http.server 5179
```

Then open http://localhost:5179 (compare) or http://localhost:5179/#build (3D builder).

## Data sources

| What | Source |
|---|---|
| Part specs and prices | [docyx/pc-part-dataset](https://github.com/docyx/pc-part-dataset) via jsDelivr: a PCPartPicker scrape with US prices, last updated July 2025 and not maintained since. The site shows the snapshot date (read from the dataset's last commit) and warns when it is over 90 days old. |
| Laptops | [DummyJSON](https://dummyjson.com) (sample data) |
| Exchange rates | [ExchangeRate-API](https://www.exchangerate-api.com) open endpoint |
| Part photos | [Open Icecat](https://icecat.biz) exact photos where the brand is covered; otherwise a Wikipedia photo of the part family |
| Exact photos for every part (optional) | [Serper.dev](https://serper.dev) Google Images. Paste your own key under **📷 Photos** in the builder. The key is stored only in your browser's localStorage and is never part of this repo. |

## Saved part photos

Exact product photos are stored in `photos/` (listed in `photos/index.json`). The site uses them before calling any API, so they keep showing after an API limit runs out. To add more, run:

```sh
node tools/save-photos.mjs                       # free: Icecat only
$env:SERPER_KEY="your-key"; node tools/save-photos.mjs   # also Google Images (PowerShell)
```

It is safe to re-run: parts already saved are skipped, and it stops using Serper when its credits run out. `MAX` sets how many of the most popular starter parts per category it checks (default 150). Commit `photos/` afterwards. Product photos belong to their manufacturers and are shown to identify the parts.

Compatibility checks and performance scores are heuristics (CPU socket comes from microarchitecture, GPU power and performance from hand-kept tables). Always double-check before buying.

## Hosting

`vercel.json` sets the security headers (a content policy that lists exactly the hosts the site calls, no framing, no camera/mic/location), caches `photos/` for a day, and has the ignored-build step that makes Vercel build when its previous deploy commit is missing (it must exit only 0 or 1). `robots.txt` and `sitemap.xml` are for search engines. Checked with axe-core (WCAG 2 A/AA): no violations on the compare page, builder, part picker or photo-key dialog.
