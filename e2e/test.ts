import { expect, test as base } from '@playwright/test'

export { expect }

export const test = base.extend<{ quiet: void }>({
  extraHTTPHeaders: async ({}, use, { testId, retry, repeatEachIndex }) => {
    await use({ 'x-mock-session': `${testId}-${retry}-${repeatEachIndex}` })
  },
  quiet: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        // The browser itself reports refused and broken requests. The scenario asserts what the person sees then.
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
      })
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})
