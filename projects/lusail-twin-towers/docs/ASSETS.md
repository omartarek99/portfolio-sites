# Assets and calibration

## Included

| Asset | Origin | Use |
|---|---|---|
| `public/marina/1.jpg` through `8.jpg` | [JMJ Group Holding, Marina Twin Towers](https://jmjgroupholding.com/development/marina-twin-towers/), in gallery order | Project photographs following the tour. Rights remain with their owners. Confirm permission before public distribution. |
| Bodoni Moda and Nunito Sans | Fontsource, SIL Open Font License | Local alternatives to IvyMode and Omnes in the project section |
| `public/marina.webp`, `public/og/marina.png` | [Original generated illustration and prompt](IMAGE.md) | Original concept and fallback for the marina view from the café |
| `public/rooms/*.webp` | Local captures of the 3D scene from `tests/e2e/capture-rooms.mjs` | Opening street view, link preview and furnished rooms without WebGL |
| `public/hdri/wasteland_clouds_2k.hdr` and `public/reflections.webp` | Sergej Majboroda, [Wasteland Clouds](https://polyhaven.com/a/wasteland_clouds), CC0 | Original for floor lighting. Rebuild the linear 1024 × 512 exterior reflection map with `node scripts/reflections.mjs`. |
| `public/hdri/venice_sunset_*.hdr` | Greg Zaal, [Venice Sunset](https://polyhaven.com/a/venice_sunset) | Dusk reflections at 1K and 2K |
| `public/hdri/shanghai_bund_*.hdr` | Greg Zaal, [Shanghai Bund](https://polyhaven.com/a/shanghai_bund) | Night reflections at 1K and 2K |
| Glass, rounded floor bands, screens, podium, paving, cars, lighting, furniture, palms, boats and skyline | Procedural meshes, instancing, materials and GLSL in this project | All live 3D views |
| Inter, Cormorant Garamond, IBM Plex Sans Arabic, Amiri | Local Fontsource packages, SIL Open Font License | Corresponding licences are in this directory |
| `public/benchmarks` | detect-gpu, MIT | Local graphics capability estimates |
| `public/basis` | Three.js distribution of Basis Universal | Optional KTX2 transcoding. See the included notices |
| Icons | Lucide React and an original line drawing for the towers | Interface and favicon |

Both lighting maps use [Poly Haven's CC0 dedication](https://polyhaven.com/license). Their pixels provide environmental light and reflections. The visible waterfront is an illustrative scene. The site contains no purchased meshes, tenant logos or third-party furniture downloads.

## Choosing a model

For a promotional site, the brief recommends the **CGTrader Lusail Marina Twin Tower royalty-free model**. The brief identifies **TurboSquid #2007720 as editorial-only**. Exclude it from promotional or commercial work unless the relevant rights are secured. Check the actual licence and web distribution rights for any purchase, including for downloadable GLB files. Store purchase records privately. Do not commit source purchases. The named exterior models have no interior layouts in the brief.

## Prepare optional files

1. In Maya or your FBX tool, apply transforms, use metres, set Y up, merge façade geometry by material and export binary glTF. Keep the shared podium at Y = 0, the tower pair centred at the origin and the main marina front toward positive Z. Naming slabs like `slab_A_12` helps with source alignment checks.
2. Export the pair as `assets-src/exterior/twin-towers.glb`. A matching file at `public/models/exterior/twin-towers.glb` replaces the exterior in the manual orbit view. The scroll tour retains the procedural façade so its openings align with each room. The loader fits its overall bounding-box height to the first configured tower including the crown and adds the XYZ offset from `building.calibration`. Verify the slab at G, the top of the lobby, 12 and the roof. For level n above ground, use `groundFloorHeight + (n - 1) * floorToFloor`. Correct nonuniform scale and floor spacing in the source. X-ray and cutaway selection continue to use the procedural data.
3. For a furnished floor, export a local model at floor elevation zero in `assets-src/floors/A-12.glb`. For furniture use `assets-src/furniture/desk.glb` or the appropriate kit item ID. Use the item footprint and centre the object on the floor. Repeated models share source buffers. Include only furniture cleared for redistribution and record its licence and creator here.
4. Run `npm run assets:optimize` to batch GLBs under the same relative paths in `public/models`. This uses glTF Transform with Meshopt, KTX2, a 2048 pixel texture limit and no simplification. Textured input requires KTX Software with the encoder on PATH. Aim for under 3 MB per floor. Use `npx gltfjsx path/to/file.glb --types` for optional typed source inspection. Restart or rebuild after adding an asset.
5. To override a plan, save `public/plans/A-12.svg` with a single closed path per room, such as `<path id="room:a12-boardroom" d="M-16 10 H-7 V16 H-16 Z"/>`. Author coordinates directly in metres with local X and Z centred on zero. One SVG unit is one metre. Keep the same room identifiers, polygon winding and door-edge order or provide explicit room data. Unmatched rooms keep their previous polygons. Recheck clearances and door positions after any changes.

The generated asset manifest lists paths only. Models take effect after validation and a rebuild. If you license a different façade, update the opening art and social preview as well.
