import { expect, test as base, type Page } from '@playwright/test'

export { expect }

type Spot = { x: number; y: number; right: number; bottom: number }
const spots = new WeakMap<Page, Spot>()
const partSpots = new WeakMap<Page, Map<string, number[]>>()

// A part of a screen and a row keep their place and size on the page, and so do the buttons in them, whatever message comes. The left edge of the save button may move with its text, as on the bar.
async function checkParts(page: Page) {
  const parts = await page.evaluate(async () => {
    await document.fonts.ready
    const isLoading = document.body.innerText.includes('Wczytuję…')
    return [...document.querySelectorAll('[data-slot=save-part], [data-slot=save-button]')].flatMap((part) => {
      if (isLoading || part.closest('[role=dialog]')) return []
      const name = part.getAttribute('aria-label') ?? document.getElementById(part.getAttribute('aria-labelledby') ?? '')?.textContent
      const edges = (element: Element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect()
        return [right + scrollX, bottom + scrollY, ...(element.matches('[type=submit]') ? [] : [left + scrollX, top + scrollY])]
      }
      const kept = [part, ...part.querySelectorAll('[type=submit], [data-slot=save-button] button')]
      const isSaved = /(^|\n)Zapisano/.test((part as HTMLElement).innerText)
      return [{ name: `${location.href} ${name}`, edges: kept.flatMap(edges).map(Math.round), alerts: isSaved ? part.querySelectorAll('[role=alert]').length : 0 }]
    })
  })
  const first = partSpots.get(page) ?? new Map<string, number[]>()
  partSpots.set(page, first)
  for (const { name, edges, alerts } of parts) {
    expect(alerts, '„zapisane” nigdy razem z ostrzeżeniem w tej samej części').toBe(0)
    const before = first.get(name) ?? edges
    first.set(name, before)
    expect(edges.length === before.length && edges.every((edge, index) => Math.abs(edge - (before[index] ?? 0)) <= 1), `${name}: część i jej przyciski stoją w miejscu, było ${before}, jest ${edges}`).toBe(true)
  }
  return parts.length > 0
}

// What a person must find on every screen, whatever has just happened to a save.
export async function checkScreen(page: Page) {
  const seen = await page.evaluate(() => {
    const box = (element: Element | null) => element?.getBoundingClientRect().toJSON() as DOMRect | undefined
    const dialog = document.querySelector('[role=dialog]')
    const bar = document.querySelector('[data-slot=save-bar]')
    const controls = [...(dialog ?? document).querySelectorAll('button, input, select, textarea, a[href]')].filter((element) => element.checkVisibility())
    return {
      size: [innerWidth, innerHeight] as const,
      isTooWide: document.documentElement.scrollWidth > innerWidth,
      dialog: box(dialog),
      bar: box(bar),
      button: box(bar?.querySelector('button[type=submit]') ?? null),
      small: controls.flatMap((element) => {
        const { width, height } = (element.closest('label') ?? element).getBoundingClientRect()
        return matchMedia('(pointer: coarse)').matches && Math.min(width, height) < 44 ? [`${element.tagName} ${element.textContent} ${width}×${height}`] : []
      }),
      isSaved: /(^|\n)(Zapisano|Zamówienie przyjęte)/.test(document.body.innerText),
      alerts: [...document.querySelectorAll('[role=alert]')].map((element) => element.textContent),
    }
  })
  const [width, height] = seen.size
  expect(seen.isTooWide, 'nic nie wystaje w bok').toBe(false)
  expect(seen.small, 'cele mają co najmniej 44 px').toEqual([])
  const hasParts = await checkParts(page)
  if (seen.isSaved && !hasParts) expect(seen.alerts, '„zapisane” nigdy razem z ostrzeżeniem').toEqual([])
  for (const box of [seen.dialog, seen.bar]) {
    if (box) expect(box.top >= 0 && box.left >= 0 && box.right <= width && box.bottom <= height + 1, 'okno i pasek mieszczą się na ekranie').toBe(true)
  }
  if (seen.button) {
    const { x, y, right, bottom } = seen.button
    const first = spots.get(page) ?? { x: (x + right) / 2, y: (y + bottom) / 2, right, bottom }
    spots.set(page, first)
    expect([right, bottom].map(Math.round), 'przycisk zapisu się nie przesuwa').toEqual([first.right, first.bottom].map(Math.round))
    expect(x < first.x && first.x < right && y < first.y, 'przycisk zapisu zostaje pod palcem').toBe(true)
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
      const report = (text: string) => /^Failed to load resource|due to access control checks\.$/.test(text) || errors.push(text)
      context.on('weberror', (error) => report(error.error().message))
      context.on('console', (message) => message.type() === 'error' && report(message.text()))
      await use()
      expect(errors).toEqual([])
      if (info.status === info.expectedStatus) for (const page of context.pages()) await checkScreen(page)
    },
    { auto: true },
  ],
})
