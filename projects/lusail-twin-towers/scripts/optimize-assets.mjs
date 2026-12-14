import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { spawnSync } from 'node:child_process'
const source = 'assets-src'
const files = existsSync(source)
  ? readdirSync(source, { recursive: true, withFileTypes: true }).filter(
      (f) => f.isFile() && f.name.endsWith('.glb'),
    )
  : []
if (!files.length) console.log('No GLBs found in assets-src. The procedural scene is ready to use.')
for (const file of files) {
  const input = join(file.parentPath, file.name)
  const output = join('public/models', relative(source, input))
  mkdirSync(dirname(output), { recursive: true })
  const run = spawnSync(
    process.execPath,
    [
      'node_modules/@gltf-transform/cli/bin/cli.js',
      'optimize',
      input,
      output,
      '--compress',
      'meshopt',
      '--texture-compress',
      'ktx2',
      '--texture-size',
      '2048',
      '--simplify',
      'false',
    ],
    { stdio: 'inherit' },
  )
  if (run.error) throw run.error
  if (run.status !== 0) throw Error('Could not optimise ' + input)
}
