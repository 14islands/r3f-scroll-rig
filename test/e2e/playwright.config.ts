import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_PORT || 4173)
const CI = !!process.env.CI
const here = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  testDir: './specs',
  outputDir: './.results',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // WebGL runs on the CPU (SwiftShader) in headless Chromium: keep parallelism modest so frame timing stays sane
  workers: CI ? 2 : 3,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? [['list'], ['html', { open: 'never', outputFolder: './.report' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
        launchOptions: {
          // same software GL everywhere, GPU or not
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        },
      },
    },
  ],
  webServer: {
    command: 'node server.mjs',
    cwd: here,
    url: `http://localhost:${port}/__versions`,
    reuseExistingServer: !CI,
    timeout: 60_000,
    stdout: 'pipe',
    env: { E2E_PORT: String(port) },
  },
})
