import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

/**
 * Use the affected WebKit projects/specs per CODEX.md §11. Both contexts remain
 * available for full audits, with separate visual baselines per project.
 */
export default defineConfig({
  testDir: './tests/visual',
  outputDir: 'test-results/webkit-artifacts',
  snapshotPathTemplate: '{testDir}/snapshots/{projectName}/{arg}{ext}',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  // Match the release commands even for a direct invocation of this config.
  retries: 0,
  workers: 1,
  reporter: [['list']],
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      maxDiffPixelRatio: 0.05,
      threshold: 0.25,
    },
  },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    colorScheme: 'light',
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    screenshot: 'only-on-failure',
    // Avoid a continuous screencast alongside dense Ping DOM snapshots on CI.
    // Retain sources, failure screenshots and every explicit visual comparison;
    // local debugging keeps the full filmstrip as well.
    trace: { mode: 'retain-on-failure', screenshots: !process.env.CI, snapshots: true, sources: true },
  },
  projects: [
    {
      name: 'webkit-desktop',
      use: {
        ...devices['Desktop Safari'],
      },
    },
    {
      name: 'webkit-iphone',
      use: {
        ...devices['iPhone 13'],
      },
    },
  ],
  webServer: {
    command: 'node ./node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
})
