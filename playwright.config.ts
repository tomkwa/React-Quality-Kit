import { defineConfig, devices } from '@playwright/test'

const port = process.env.PORT ?? '5173'
const url = `http://localhost:${port}`

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'reports/browser',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: url, locale: 'pl-PL', video: 'on', screenshot: 'on', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'ipad-poziomo', use: devices['iPad Pro 11 landscape'] },
    { name: 'ipad-pionowo', use: devices['iPad Pro 11'] },
  ],
  webServer: { command: `npm run dev -- --config e2e/vite.config.ts --port ${port} --strictPort`, url, reuseExistingServer: false },
})
