import type { Page, Route } from '@playwright/test'

// The development server closes idle connections, which Playwright reports as ECONNRESET.
export const maxRetries = 3

// Keeps what was sent, so a scenario can tell a repeat from a second save.
export async function onSave(page: Page, handler: (route: Route, turn: number) => Promise<unknown>) {
  const sent: Record<string, unknown>[] = []
  await page.route('**/api/**', async (route) => {
    const { 'idempotency-key': id, 'if-match': version } = route.request().headers()
    if (!id) return route.fallback()
    sent.push({ id, version, body: route.request().postDataJSON() })
    await handler(route, sent.length)
  })
  return sent
}

export const pass = (route: Route) => route.continue()
export const refuse = (status: number, error: string) => (route: Route) => route.fulfill({ status, json: { error } })
export const loseAnswer = async (route: Route) => {
  await route.fetch({ maxRetries })
  await route.abort()
}

// Only reading fails. A save goes on as it would.
export const breakReadsOf = (page: Page, address: string, status: number) =>
  page.route(address, (route) => (route.request().method() === 'GET' ? refuse(status, 'BROKEN')(route) : route.fallback()))

// Holds an answer back until the scenario lets it go, however late the request comes.
export function gate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

export const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))

// Both clicks come before the page can draw anything new.
export const clickTwice = (page: Page, name: string) =>
  page.getByRole('button', { name }).evaluate((button: HTMLButtonElement) => {
    button.click()
    button.click()
  })

// Every read that leaves the page counts, also one that a scenario holds back or refuses.
export function countReads(page: Page, address: RegExp) {
  const reads: string[] = []
  page.on('request', (request) => {
    const { pathname, search } = new URL(request.url())
    if (request.method() === 'GET' && address.test(pathname + search)) reads.push(pathname + search)
  })
  return reads
}

// From now on the server says nothing until the scenario lets it.
export async function holdReads(page: Page, address: RegExp | string) {
  const answer = gate()
  await page.route(address, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    await answer.opened
    await route.continue().catch(() => {})
  })
  return answer.open
}
