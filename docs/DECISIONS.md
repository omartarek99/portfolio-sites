# Build notes

## Scope and provenance

The project has a separate package and lockfile and runs independently. It does not require a purchased mesh.

The brief lists B2, B1, G and the numbered levels 1 through 34. This produces 37 levels per tower. G is separate from the 34 numbered levels. Level 34 is mechanical. The residential or commercial status of any actual unit, building height, tenant details and visitor comments require confirmation before use in a public guide. Tenant and note dates are seeded from the supplied specification. They do not record a field inspection. Regus is assigned to A by default because the brief does not specify which tower it occupies. The alternative full-floor arrangement is a demonstration available on the serviced levels.

There are 1,285 generated room and service records across the default schedules. Service shafts, electrical spaces and maintenance closets have geometry and no entry action. Every other space can be reached from the room list. Room areas and capacities are illustrative. Category colours and office furnishings distinguish types. Repeated furniture is made of shared primitive instances, so individual chairs and tables are simplified representations. Visitor notes use a single washroom pin and a pin on each stairwell. This gives four pins on an ordinary floor and five on an eligible café floor.

## Presentation

The opening camera stands at pedestrian height and looks up the boulevard. A long lens frames both rooflines, with the white crown on the left and the red one on the right. The first gesture pulls back for the title. Further scrolling tilts the view down toward the lobby. The 4.32 m spacing on A and 4 m on B approximate their relative heights from that angle. The tour retains the 34 numbered levels in the brief. [JMJ’s project page](https://jmjgroupholding.com/development/marina-twin-towers/) describes 32 storeys. The coloured bands and setbacks follow the reference image. Their dimensions and the rear outlines are estimates. The front glazing stays aligned with the existing rooms. The metal screens, projecting glazing bars and curved windows share a single mesh per tower, with openings cut from all three layers at the same coordinates.

The boulevard, entrances, rooms and waterfront views share a scene and a camera. The street is an illustrative setting, with a palm-lined avenue, an intersection, textured paving and parked cars. The room sets retain their views of the marina. Room dimensions determine the openings in the curtain wall. A cubic path takes the camera from the street through those openings. It follows the interior eye and target paths, then pulls back and rises along the façade. Browser scroll position drives the path in both directions. The renderer runs on demand. Only the current and adjacent rooms are furnished at once. A still of the opening frame covers initial loading. Reduced motion uses a fixed viewpoint for each space. The interior finishes and window views are design studies, independent of the simplified miniature furniture on the floor plans.

We use an isolated floor against a dark studio background to keep its walls, furniture and entrances legible. Three translucent lower plates indicate depth. Upper geometry is removed. A scene dissolve covers changes between outside, X-ray and studio views. The café view restores a procedural skyline and water. With reduced motion, movement between views is immediate, and a window view persists until dismissed.

The stack and floor geometry use custom instanced meshes and lightweight hit proxies. The floor cache holds at most six sets of plain room records. It preloads two neighbours in either direction. Active meshes are built only for the displayed level and disposed on change. The 37-level index uses a bounded, native scrolling list. We render a separate horizontal rail on small screens. A static HTML directory is available if JavaScript is disabled. Without WebGL, users still have the search palette, room details, clickable stacked levels and SVG floor plans.

The room tour uses instanced furniture, procedural stone and timber finishes, and baked floor shading. The marina lighting changes with the current level. The floor explorer uses locally stored lighting maps. Medium and high use postprocessing for bloom. The initial app route is static, with camera and graphics code loaded separately.

## Verification

The default schedule and data checks cover 74 levels, all ten layouts and all 51 room types. Unit tests exercise geometric separation, door clearance, room areas, placement, search, bilingual keys, cache bounds and URL round trips. Component tests cover the room information and the elevator index.

A prior low-tier budget run of the floor explorer used Chrome with software WebGL and a 900 × 700 viewport. It warmed the cache, visited floors 1–30, returned to level 6 and forced garbage collection at both endpoints. The measured JavaScript heap grew from 13,248,352 to 14,401,540 bytes (8.7%). Renderer counts returned to 23 geometries and four textures. Floor 12 reported 58 draw calls and 47,596 triangles. This sample covers the supplied procedural assets. Physical-device frame rates, cellular-network timings and third-party model performance require separate measurement. Optional GLB and SVG overrides have no supplied real model to compare against.
