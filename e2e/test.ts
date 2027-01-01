import { expect, test as base, type Page } from '@playwright/test'

export { expect }

// What a person must find on every screen, whatever has just happened. It runs after every scenario.
async function checkScreen(page: Page) {
  const seen = await page.evaluate(async () => {
    await document.fonts.ready
    const isSaved = (place: Element) => /(^|[\n\t])(Zapisano|Zamówienie przyjęte|The note is saved|Saved,|Order placed)/.test((place as HTMLElement).innerText)
    const isFailedRead = (alert: Element) => [...alert.querySelectorAll('button')].some((button) => /^(Wczytaj ponownie|Load again)$/.test(button.textContent))
    const dialog = document.querySelector('[role=dialog]')
    const controls = [...(dialog ?? document).querySelectorAll('button, input, select, textarea, a[href]')].filter((element) => element.checkVisibility())
    return {
      size: [innerWidth, innerHeight] as const,
      isTooWide: document.documentElement.scrollWidth > innerWidth,
      dialog: dialog?.getBoundingClientRect().toJSON() as DOMRect | undefined,
      small: controls.flatMap((element) => {
        const { width, height } = (element.closest('label') ?? element).getBoundingClientRect()
        return matchMedia('(pointer: coarse)').matches && Math.min(width, height) < 44 ? [`${element.tagName} ${element.textContent} ${width}×${height}`] : []
      }),
      // One row can be saved while another is refused. Within one row, or outside rows, it is a contradiction. A read that failed is not: what was saved stays saved.
      contradictions: [...document.querySelectorAll('[role=alert]')].filter((alert) => !isFailedRead(alert) && isSaved(alert.closest('li, tr, article, [role=row], [role=listitem]') ?? document.body)).map((alert) => alert.textContent),
    }
  })
  const [width, height] = seen.size
  expect(seen.isTooWide, 'nic nie wystaje w bok').toBe(false)
  expect(seen.small, 'cele mają co najmniej 44 px').toEqual([])
  expect(seen.contradictions, '„zapisane” nigdy razem z ostrzeżeniem').toEqual([])
  if (seen.dialog) {
    const { top, left, right, bottom } = seen.dialog
    expect(top >= 0 && left >= 0 && right <= width && bottom <= height + 1, 'okno mieści się na ekranie').toBe(true)
  }
  const place = seen.dialog ? page.getByRole('dialog') : page.locator('body')
  for (const control of await place.locator('button:visible, input:visible, select:visible, textarea:visible, a[href]:visible').all()) {
    await expect(control, 'każde pole i przycisk ma nazwę').toHaveAccessibleName(/\S/)
  }
}

export const test = base.extend<{ quiet: void }>({
  extraHTTPHeaders: async ({}, use, { testId, retry, repeatEachIndex }) => {
    await use({ 'x-mock-session': `${testId}-${retry}-${repeatEachIndex}` })
  },
  quiet: [
    async ({ context }, use, info) => {
      const errors: string[] = []
      // The browser itself reports refused and broken requests, WebKit now and then as an error of the page. The scenario asserts what the person sees then.
      // A screen whose code could not be fetched is reported by React in development and by the browser in the built application. The router then handles it.
      const report = (text: string) => /^Failed to load resource|due to access control checks\.$|occurred in the <Lazy> component|Failed to fetch dynamically imported module|Importing a module script failed/.test(text) || errors.push(text)
      context.on('weberror', (error) => report(error.error().message))
      context.on('console', (message) => message.type() === 'error' && report(message.text()))
      await use()
      expect(errors).toEqual([])
      if (info.status === info.expectedStatus) for (const page of context.pages()) await checkScreen(page)
    },
    { auto: true },
  ],
})
