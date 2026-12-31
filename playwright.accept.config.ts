import { defineConfig } from '@playwright/test'
import scenarios, { built } from './playwright.config.ts'

// A person watches this recording: every step is a caption, every click has a pointer, and nothing happens too fast to see.
export default defineConfig({
  ...scenarios,
  testDir: 'tmp/accept',
  outputDir: 'reports/accept',
  workers: 1,
  timeout: 180_000,
  globalSetup: './e2e/commit.ts',
  projects: (scenarios.projects ?? []).map((project) => ({
    ...project,
    use: {
      ...project.use,
      launchOptions: { slowMo: 250 },
      video: {
        mode: 'on',
        size: project.use?.viewport ?? { width: 1440, height: 900 },
        show: { actions: { duration: 700, style: { title: 'display: none', highlight: 'outline: 3px solid #2563eb' } }, test: { level: 'step', position: 'bottom', fontSize: 22 } },
      },
    },
  })),
  webServer: built,
})
