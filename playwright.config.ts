import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const url = process.env.TEST_URL || 'http://127.0.0.1:3188'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  retries: 0,
  timeout: 65000,
  expect: { timeout: 15000 },
  use: {
    baseURL: url,
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    channel: existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined,
    launchOptions: {
      // Exercise the actual Windows shader compiler as well as the
      // reproducible software renderer used by CI.
      args:
        process.env.TEST_D3D11 === '1'
          ? ['--use-angle=d3d11']
          : [
              '--enable-unsafe-swiftshader',
              '--use-angle=swiftshader',
              '--ignore-gpu-blocklist',
              '--use-gl=angle',
            ],
    },
  },
  webServer: process.env.TEST_URL
    ? undefined
    : { command: 'npm run start -- -p 3188', url, timeout: 120000, reuseExistingServer: true },
})
