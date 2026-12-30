import { defineConfig, devices } from '@playwright/test'

export const BASE_URL = 'http://localhost:3100'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'de-DE',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'], testIgnore: 'phone.spec.ts' },
    { name: 'phone', use: devices['Pixel 7'], testMatch: ['phone.spec.ts', 'accessibility.spec.ts'] },
  ],
  webServer: {
    command: 'bun tests/e2e/server.ts',
    url: `${BASE_URL}/api/health/ready`,
    // drops the test database
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
})
