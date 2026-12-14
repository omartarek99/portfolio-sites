// Build the range-limited reflection texture used by the two façade shaders.
// Keep the original HDR for environment lighting in the interactive floor plans.
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { FloatType } from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

const raw = await readFile('public/hdri/wasteland_clouds_2k.hdr')
const { width, height, data } = new HDRLoader()
  .setDataType(FloatType)
  .parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
// Encode linear values up to the podium's maximum (1.6 / 0.6). Three's
// TextureLoader keeps the map untagged. The shader decodes it with one multiply.
const rgb = Buffer.alloc(width * height * 3)
for (let i = 0; i < width * height; i++)
  for (let channel = 0; channel < 3; channel++)
    rgb[i * 3 + channel] = Math.round(Math.min(1, data[4 * i + channel] / 3) * 255)

const output = await sharp(rgb, { raw: { width, height, channels: 3 } })
  .resize(1024, 512)
  .webp({ quality: 94 })
  .toFile('public/reflections.webp')
console.log('Reflection map bytes', output.size)
