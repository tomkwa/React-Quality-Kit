import { AxeBuilder } from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'

export { expect }

// The same screen with other words needs no second look, and a look takes half a second. A text or a description that appears or goes empty makes another screen.
const lookedAt = new Set<string>()

async function checkAccess(page: Page) {
  // What lies under the menu only because the page is scrolled is no fault.
  await page.evaluate(() => window.scrollTo(0, 0))
  const look = await page.evaluate(async () => {
    // WebKit ends an animation inside content-visibility without ever keeping its promise, so its state is asked instead.
    const isMoving = (animation: Animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().endTime !== Infinity
    while (document.getAnimations().some(isMoving)) await new Promise(requestAnimationFrame)
    const isState = (name: string) => /^(?:role|disabled|aria-(?!label|describedby|controls|owns|posinset))/.test(name)
    const shape = (element: Element) => [element.tagName, element.className, ...[...element.attributes].map(({ name, value }) => name + (isState(name) ? value : value.trim() === '')), element.textContent?.trim() === '', element.matches(':focus')].join(' ')
    return [innerWidth, ...new Set([...document.querySelectorAll('body *')].map(shape))].join('\n')
  })
  if (lookedAt.has(look)) return
  lookedAt.add(look)
  // The guards of Base UI around an open dialog are never read out, nor is the page behind an open list.
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('[data-base-ui-focus-guard]').exclude('[data-base-ui-inert]').analyze()
  expect(violations.flatMap(({ id, nodes }) => nodes.map(({ target, failureSummary }) => `${id} ${target.join(' ')}: ${failureSummary}`)), 'każdy może to przeczytać i obsłużyć').toEqual([])
}

const namelessIn = (names: string) => names.split('\n').filter((line) => /^\s*- (?:button|checkbox|combobox|link|menuitem|option|radio|searchbox|slider|spinbutton|switch|tab|textbox)\b(?![^:]*")/.test(line))

// What a person must find on every screen, whatever has just happened. It runs after every scenario.
async function checkScreen(page: Page) {
  if (page.url() === 'about:blank') return
  const seen = await page.evaluate(async () => {
    await document.fonts.ready
    // A dialog and a tab save something of their own.
    const partOf = (element: Element) => element.closest('[role=dialog], [role=tabpanel]')
    const isSavedBeside = (alert: Element) =>
      [...(alert.closest('li, tr, article, [role=row], [role=listitem]') ?? document.body).querySelectorAll('[data-tone=saved]')].some((saved) => partOf(saved) === partOf(alert))
    const dialog = document.querySelector('[role=dialog]')
    // Safari gets guards around an open dialog that look like buttons. They only pass the focus on and need no name.
    for (const guard of document.querySelectorAll('[data-base-ui-focus-guard]')) guard.setAttribute('aria-hidden', 'true')
    const controls = [...(dialog ?? document).querySelectorAll('button, input:not([aria-hidden=true]), select, textarea, a[href]')].filter((element) => element.checkVisibility())
    return {
      size: [innerWidth, innerHeight] as const,
      isTooWide: document.documentElement.scrollWidth > innerWidth,
      dialog: dialog?.getBoundingClientRect().toJSON() as DOMRect | undefined,
      small: controls.flatMap((element) => {
        const { width, height } = (element.closest('label') ?? element).getBoundingClientRect()
        return matchMedia('(pointer: coarse)').matches && Math.min(width, height) < 44 ? [`${element.tagName} ${element.textContent} ${width}×${height}`] : []
      }),
      // One row can be saved while another is refused. Within one row, or outside rows, it is a contradiction. A read that failed is not: what was saved stays saved.
      contradictions: [...document.querySelectorAll('[role=alert]')].filter((alert) => alert.getAttribute('data-tone') !== 'not-read' && isSavedBeside(alert)).map((alert) => alert.textContent),
    }
  })
  // All names are read at one moment. Asked one by one, a control that disappears in between would fail the scenario.
  const names = await page.locator('body').ariaSnapshot()
  await checkAccess(page)
  const [width, height] = seen.size
  expect(seen.isTooWide, 'nic nie wystaje w bok').toBe(false)
  expect(seen.small, 'cele mają co najmniej 44 px').toEqual([])
  expect(seen.contradictions, '„zapisane” nigdy razem z ostrzeżeniem').toEqual([])
  if (seen.dialog) {
    const { top, left, right, bottom } = seen.dialog
    expect(top >= 0 && left >= 0 && right <= width && bottom <= height + 1, 'okno mieści się na ekranie').toBe(true)
  }
  expect(namelessIn(names), 'każde pole i przycisk ma nazwę').toEqual([])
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
