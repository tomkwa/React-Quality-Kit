import { defineConfig, devices } from '@playwright/test'

const port = process.env.PORT ?? '5173'
const url = `http://localhost:${port}`
const serve = `--port ${port} --strictPort`

export const built = { command: `npm run build && npx vite preview ${serve}`, url, reuseExistingServer: false, timeout: 180_000 }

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
  webServer: process.env.CI ? built : { command: `npm run dev -- ${serve}`, url, reuseExistingServer: false },
})
