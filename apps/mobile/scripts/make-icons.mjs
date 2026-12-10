// Renders the app icons from the Vizo "V" mark (viewBox 0 0 64 64). Run: node scripts/make-icons.mjs
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const BG = '#08090d';
const V = 'M8 10h13l17 44H25zM50 10h5.5L34 54h-4z'; // bbox x 8–55.5, y 10–54 → centre (31.75, 32)

/** square PNG of `size` px: optional solid background, the mark scaled by `s` and centred */
const render = async (file, size, s, { bg, fill = '#fff' } = {}) => {
  const [tx, ty] = [size / 2 - 31.75 * s, size / 2 - 32 * s];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    (bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : '') +
    `<path transform="translate(${tx} ${ty}) scale(${s})" fill="${fill}" d="${V}"/></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(join(OUT, file));
  console.log(`${file} ${size}x${size}`);
};

await mkdir(OUT, { recursive: true });
await render('icon.png', 1024, 10, { bg: BG }); // store/legacy icon
await render('adaptive-icon.png', 1024, 7.5); // foreground only; mark stays inside the 66dp safe zone
await render('splash-icon.png', 1024, 13); // shown at 160dp wide on #08090d
await render('notification-icon.png', 96, 1.5); // monochrome: Android uses only the alpha channel
await render('favicon.png', 48, 0.8, { bg: BG });
