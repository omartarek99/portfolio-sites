# Design review: removing the generic look

Reviewed as a frontend engineer would: spacing, type, palette, decoration, motion, contrast, focus and copy.
Scope: the website. The Android app was only reviewed on paper (see the end); nothing in it was changed.

## What I found, and what this branch changes

| Area | Finding | Action |
|---|---|---|
| Palette | A blue-to-violet gradient fills avatars, progress bars and the active sidebar item in the dashboard and customer portal. It is the most recognisable "AI gradient" on the site. | **Changed**: solid `#2e5bff`, the same accent the public pages already use. |
| Glow | The newest project card had a turning rainbow ring and a blurred halo behind it. | **Changed**: removed. The card keeps its "New" label. |
| Glow | The dashboard sat on three soft blue, violet and cyan colour blobs. | **Changed**: removed. Flat page background, glass cards unchanged. |
| Motion | Three unused infinite animations (marquee, float, spin) were still defined. | **Changed**: removed. The only looping motion left is the small scroll cue arrow, which stops under reduced motion. |
| Emoji icons | None found in the pages or copy. | Nothing to do. |
| Contrast | Small grey numbers on the home page and About cards failed the contrast check. | Done earlier (commit `2d9b9bf`). |
| Focus | Visible focus rings exist on the public pages and the platform. An automated scan found no focus or label errors. | Nothing to do. |
| Copy | Filler and invented claims were removed in the wording audit. | Done earlier. |

## Left for you to decide (not changed on purpose)

1. **Gradient fade on the big titles** (`--vz-title-start` to `--vz-title-end`). It is subtle, and it is part of the big-type identity you asked me to keep. If you want zero gradients, set both variables to the same colour in `globals.css`.
2. **The desert video backdrop** on the hero and closing scene. You chose it, so it stays.
3. **Spacing scale.** Sections use Tailwind's spacing steps, but there are one-off sizes such as `rounded-[2.5rem]`, `rounded-[2rem]` and `gap-5`. A clean-up needs a visual pass on every page, so it is better as its own task.
4. **Frosted glass** on the dashboard and the customer project page. It is contained to those pages. A flat, bordered card style would look plainer and more serious.

## Android app (suggestions only, nothing touched)

- Use the same solid accent and drop any gradient fills or glows.
- Use the same copy as the site: the new slogan, "Starts at" prices, "Discover our packages".
- Check text contrast on small grey labels, and give every tappable item at least a 48dp target.
- Testing on an emulator or a device is waiting for your approval. I have not run any.
