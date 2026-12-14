# Lusail Marina Twin Towers · Explore

A bilingual architectural tour built with Next.js 15, React Three Fiber and Three.js. Scroll from a street in Lusail Marina through the glass lobby doors and explore the furnished rooms at eye level. The supplied configuration covers towers A and B, each from B2 through G to 34, with 51 types of rooms and service spaces across ten layouts. Everything required by the base experience is local.

![The opening view](docs/arrival.webp)

The first scroll, swipe or down arrow reveals the title. Scroll again to approach the doors. After the final room, keep scrolling to see the project details and eight photographs from [JMJ Group Holding](https://jmjgroupholding.com/development/marina-twin-towers/). Select a photograph for the full image. The gallery supports swipes, arrow keys and reduced motion. Automatic playback continues into the project section.

[Title reveal](docs/title.webp) · [Project details](docs/details.webp) · [Photo gallery](docs/gallery.webp)

To refresh all opening and room previews, run `node tests/e2e/capture-rooms.mjs` with the site running on port 3187.

## Run locally

Use Node.js 22.12 or newer and npm. Development and production share the same data validation step.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For production, run `npm run build` and `npm start`. There is no account, database, external asset purchase or API key requirement.

* Once the title appears, scroll, swipe up or choose **Enter the towers** to enter the lobby. Keep scrolling to walk through the room, pull back through the glass and rise along the façade to the next window. Scroll up to retrace the route. On the approach, see the selected tower’s upper floors, basements and tour stops. The arrow keys move between rooms. **Play tour** advances automatically. Use the header button to pause or resume, or scroll to take over. The tour is silent.
* Tower A goes from reception to the VIP office, business lounge, boardroom, Plan B Cafe and 212 Cafe. Tower B visits the lobby, shop, office suite and VIP office. **Overview** returns to the street.
* **Explore floor** opens the plan for your current room. **All floors** opens the 3D floor stack. Select **Show exterior** to orbit the towers. Scroll down or swipe up over the model to fly into the selected tower from your current angle. You can also pick a level on the stack or use the elevator rail. Scroll to the bottom of the rail to show B1 and B2.
* In a floor or room view, drag to orbit, right-drag to pan and scroll to zoom. On touch screens use two fingers to zoom and pan. Tap a room, use the room list, or press Ctrl+K or ⌘K to search both towers.
* On a floor, press ↑ or ↓ to move between levels, ← or → to cycle rooms, Enter to focus, Esc to go back, T to change towers, P for the plan, L for labels and ? for shortcuts. The language control switches English and Arabic. Settings contains the quality and reduced motion controls.
* Visitor notes start switched off. On a floor, select the comment icon, then a pin to read the dated summaries. On a phone use the layers button beside the title. The room sheet has three heights. Drag or tap its handle.
* The live scene starts on page load. A still of the opening frame covers the short wait for WebGL. Direct links load their requested view immediately. WebGL 2 is required for 3D. Browsers without WebGL display a rendered view of each room with the same navigation, floor plans and search. Reduced motion keeps the camera still within each room.

![Eye-level walkthrough](docs/walkthrough.webp)

### Links to try

| View | Query string |
|---|---|
| Boardroom | `?tower=A&floor=12&room=a12-boardroom` |
| Plan B Cafe | `?tower=A&floor=20&room=a20-cafe-planb` |
| 212 Cafe | `?tower=A&floor=30&room=a30-cafe-212` |
| Arabic plan | `?tower=A&floor=11&lang=ar&layers=plan,notes` |
| Second tower | `?tower=B&floor=6&layers=labels` |

![The boardroom on level 12](docs/boardroom.webp)

[See the boardroom walkthrough](docs/boardroom-walk.webp) · [See the meeting floor](docs/regus.webp) · [See the phone layout](docs/mobile.webp)

## Change the building

All dimensions are metres. Data validation runs on startup and before the production build. Run `npm run data:validate` after changing configuration.

1. Edit `data/building.json` for labels, estimated heights, footprints, floor count, position, podium, camera journey, lift count and exterior calibration. Keep `verified` false until the dimensions are confirmed. If the count changes, update the matching schedule and journey stops.
2. The ranges in `data/floors.A.json` and `data/floors.B.json` cover recurring layouts. A floor entry with a matching level takes precedence over a tenant assignment, which takes precedence over a range. Place named businesses, tower assignments, dates and external links in `data/tenants.json`. If you move serviced layouts, update both itineraries to match.
3. Edit `data/layouts.json` to change a floor template. Each of four strips, in north, east, south, west order, has weighted room types. The shared core is generated separately. A nonempty explicit `rooms` array replaces that floor's entire layout. Run `node scripts/generate-floors.mjs` to export editable examples to `out/data`.
4. Define a room type in `data/roomTypes.json` with its bilingual label, category name, colour, capacity, area range, description and furniture set. Add the set to `data/furnitureKit.json`, then use its type ID in a layout. A new primitive needs a recipe in `components/canvas/floor/Furniture.ts`. A furniture GLB can use the item ID as its file name.
5. Keep feedback in `data/visitorNotes.json`. Each note has a scope, type prefix, sentiment, two translations and review date. The supplied dates and tenant information reflect the brief. Check them with the owner before publication.
6. Update both files in `data/i18n` for any new interface copy. Arabic is a first draft. A fluent reviewer should check terminology, proper nouns, reading order, truncation, western numerals and the placement of mixed Arabic and Latin labels on small screens before changing `needsReview`.

## Interior walk

Each entry in `journey.A` or `journey.B` specifies a floor and a room type present on that floor. The validator checks all stops and rejects repeated room types in a route. The walkthrough uses illustrative, furnished sets, built in metres in `components/canvas/walk/fitOut.ts`. The façade openings and the rooms share dimensions and positions in `lib/visits.ts`. The continuous flight in `components/canvas/camera/flight.ts` follows the interior paths in `components/canvas/camera/paths.ts`. After changing the sets, serve the site on port 3187 or set `TEST_URL` and run `node tests/e2e/capture-rooms.mjs` to regenerate the fallback WebP files in `public/rooms`.

## Models and artwork

The procedural tower and furniture work without purchased models. See [the asset guide](docs/ASSETS.md) for model licences, Maya export, alignment, KTX2 compression, SVG coordinates and attribution. Put licensed source files in `assets-src` and run `npm run assets:optimize`. Restart the dev server after adding or replacing files so the local manifest is regenerated.

## Quality and testing

Low uses 1× resolution and a procedural water shader. Medium adds antialiasing and bloom with up to 1.5× resolution. High adds real water reflections, shadows, grain and higher resolution lighting up to 2×. Auto starts conservatively, uses local GPU data and can step down on slow devices. A manual choice is saved in the browser. Use Low for software rendering. On desktop, use the top controls to change quality.

```sh
npm run ci
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests use an installed Windows Chrome when present. Set `TEST_URL` to point them at an existing local server. `node tests/e2e/preview.mjs hero '#0.33' '#0.5' mobile` writes local screenshots to `test-results/previews`. The default for that script is port 3187. For a memory and geometry sample, build with `NEXT_PUBLIC_RENDER_STATS=1`, serve locally and run `node tests/e2e/budget.mjs`. See [the build notes](docs/DECISIONS.md) for scope and checks.

On Windows set `TEST_D3D11=1` for a second browser run with native Direct3D. This catches graphics driver issues that SwiftShader can miss. Auto quality uses the lighter rendering path for Intel HD and UHD graphics to reduce stutter on approach. Manual quality overrides take precedence.

### Exterior performance check

After building, run `npm run start -- -H 127.0.0.1 -p 3187` and run `npm run test:performance` in a second terminal. Set `TEST_URL` for another local production server. The check expects the small reflection map, under 1.5 MB of opening resources, fewer than ten animation callbacks in an idle second, and no idle or gallery WebGL draws.

| Production sample | f832d0c | Optimized |
| --- | ---: | ---: |
| Encoded resource bodies at startup | 7,683,187 B | 1,235,679 B |
| JavaScript within that total | 816,673 B | 772,268 B |
| Animation callbacks in one idle second | 75 | 0 |
| WebGL draws during six gallery scrolls | 144 | 0 |

Both samples used a fresh Chromium context at 900 × 700, Low quality, motion enabled and SwiftShader. Resource Timing counts completed resources and excludes the HTML document. These checks measure browser work. Frame rates and load times depend on the device and network.

## Deploy

Point Vercel's root directory to this project, set `NEXT_PUBLIC_SITE_URL` to the final origin and build with Node 22 or 24. The App Router prerenders the main route, sitemap and robots file. Next.js supplies immutable headers for model, texture and HDR directories. Use versioned filenames or invalidate old caches when replacing assets. The workflow under `.github/workflows` applies when this directory is the repository root.

## Independence

Independent visualisation. Interior layouts are illustrative. Consult official plans for dimensions. Business names are shown for information only and are not affiliated with this site.
