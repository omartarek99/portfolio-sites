import { defineConfig } from 'tsup';

// @vizo/shared ships TS source (main: src/index.ts), so it is bundled; everything else stays external
// and is installed by `pnpm deploy --prod` in the Docker image.
export default defineConfig({
  entry: ['src/server.ts', 'src/worker.ts', 'src/cli.ts'],
  format: 'esm',
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  splitting: true,
  sourcemap: true,
  noExternal: ['@vizo/shared'],
});
