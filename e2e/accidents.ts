import { randomUUID } from 'node:crypto'
import type { APIRequestContext, Page, Route } from '@playwright/test'
import type { SaveButton } from '../src/components/SaveButton.tsx'
import type { SaveSection } from '../src/components/SaveForm.tsx'
import { checkScreen, expect, test } from './test.ts'

type TitleOf<Shape extends (props: any) => unknown> = Parameters<Shape>[0]['texts']['title']
type Screen = {
  open: (request: APIRequestContext) => Promise<{ screen: string; document: string }>
  fill?: (page: Page) => Promise<unknown>
  submit: string
  part?: TitleOf<typeof SaveSection>
  row?: TitleOf<typeof SaveButton>
  saved: Record<string, unknown>
  done?: RegExp
  someoneElse?: { method: string; path: string; data: Record<string, unknown> }
}

export const drafts = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('draft:')))

// The development server closes idle connections, which Playwright reports as ECONNRESET.
const maxRetries = 3

export const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))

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

// Holds an answer back until the scenario lets it go, however late the request comes.
export function gate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

const pass = (route: Route) => route.continue()
export const loseAnswer = async (route: Route) => {
  await route.fetch()
  await route.abort()
}
const refuse = (status: number, error: string) => (route: Route) => route.fulfill({ status, json: { error } })

export async function change(request: APIRequestContext, document: string, { method, path, data }: NonNullable<Screen['someoneElse']>) {
  const { version } = await (await request.get(`/api${document}`, { maxRetries })).json()
  const headers = { 'Idempotency-Key': randomUUID(), 'If-Match': `"${version}"` }
  expect((await request.fetch(`/api${document}${path}`, { method, data, headers, maxRetries })).status()).toBe(200)
}

// Every accident a save can have, on the screen of one feature. `part` is the title of a SaveSection on it, `row` the title of a SaveButton. An action that nothing is typed for leaves out `fill`. The effect is checked by reading the document back, so API_URL runs the same scenarios on the real API.
export function accidents(name: string, { open, fill, submit, part, row, saved, done = /^Zapisano /, someoneElse }: Screen) {
  // An open dialog hides the screen behind it from people, but its fields still have to keep what was typed.
  const named = { name: part ?? row ?? '', exact: true, includeHidden: true }
  const place = (page: Page) => (part ? page.getByRole('form', named) : row ? page.getByRole('group', named) : page.locator('body'))
  const button = (page: Page) => place(page).getByRole('button', { name: submit })
  const finish = (page: Page) => place(page).getByRole('button', { name: 'Sprawdź i dokończ' })
  const discard = (page: Page) => place(page).getByRole('button', { name: 'Odrzuć moje zmiany' })
  const alert = (page: Page) => place(page).getByRole('alert')
  const form = (page: Page) => (part ? place(page).locator('fieldset') : place(page).locator('form fieldset'))
  const fields = (page: Page) => form(page).locator('input, select, textarea')
  const typed = (page: Page) =>
    fields(page).evaluateAll((all) => (all as HTMLInputElement[]).map(({ type, checked, value }) => (type === 'checkbox' || type === 'radio' ? checked : value)))

  async function isUnsure(page: Page, values: unknown[]) {
    await expect(alert(page)).toContainText('Nie wiemy, czy udało się zapisać')
    if (!row) await expect(place(page).getByText('Pola zablokowane do sprawdzenia').locator('[data-icon=lock]')).toBeVisible()
    await expect(finish(page)).toBeEnabled()
    expect(await typed(page)).toEqual(values)
    for (const control of await form(page).locator('input, select, textarea, button').all()) await expect(control).toBeDisabled()
    await expect(discard(page)).toHaveCount(0)
    await checkScreen(page)
  }

  async function start(page: Page) {
    const { screen, document } = await open(page.request)
    const read = async () => (await page.request.get(`/api${document}`, { maxRetries })).json()
    const count = async () => Number(((await read()).version ?? '0.0').split('.')[0])
    const before = await count()
    const visit = async (tab: Page) => {
      await tab.goto(screen)
      await expect(button(tab)).toBeVisible()
      await checkScreen(tab)
    }
    const write = async () => {
      await fill?.(page)
      await expect(button(page)).toBeEnabled()
      await checkScreen(page)
      return typed(page)
    }
    const savedTimes = async (times: number) => expect(await count()).toBe(before + times)
    const isSaved = async (tab: Page, times = 1) => {
      await expect(place(tab).getByText(done).first()).toBeVisible()
      expect(await read()).toMatchObject(saved)
      await savedTimes(times)
      expect(await drafts(tab)).toEqual([])
      await checkScreen(tab)
    }
    await visit(page)
    return { screen, document, visit, write, count, before, savedTimes, isSaved, untouched: await typed(page) }
  }

  test.describe(`${name}: wypadki przy zapisie`, () => {
    test('podwójny klik zapisuje raz', async ({ page }) => {
      const { write, isSaved } = await start(page)
      const sent = await onSave(page, pass)
      await write()
      await button(page).evaluate((element: HTMLButtonElement) => {
        element.click()
        element.click()
      })
      await isSaved(page)
      expect(sent).toHaveLength(1)
    })

    test('bez sieci człowiek wie od razu, a po jej powrocie kończy ten sam zapis', async ({ page, context }) => {
      const { write, savedTimes, isSaved } = await start(page)
      const values = await write()
      await context.setOffline(true)
      await button(page).click()
      await isUnsure(page, values)
      await context.setOffline(false)
      await savedTimes(0)
      await finish(page).click()
      await isSaved(page)
    })

    test('odpowiedź zginęła po zapisie: powtórka wysyła to samo i niczego nie powiela', async ({ page }) => {
      const { write, savedTimes, isSaved } = await start(page)
      const sent = await onSave(page, (route, turn) => (turn > 1 ? pass(route) : loseAnswer(route)))
      const values = await write()
      await button(page).click()
      await isUnsure(page, values)
      await savedTimes(1)
      const read = page.waitForResponse((response) => response.request().method() === 'GET')
      await comeBack(page)
      await read
      await isUnsure(page, values)
      await finish(page).click()
      await isSaved(page)
      expect(sent).toHaveLength(2)
      expect(sent[1]).toEqual(sent[0])
    })

    test('serwer milczy: po 15 sekundach człowiek może dokończyć', async ({ page }) => {
      await page.clock.install()
      const { write, isSaved } = await start(page)
      await onSave(page, async (route, turn) => turn > 1 && pass(route))
      const values = await write()
      await button(page).click()
      await expect(place(page).getByRole('button', { name: 'Zapisywanie…' })).toBeDisabled()
      for (const field of await fields(page).all()) await expect(field).toBeDisabled()
      await checkScreen(page)
      await page.clock.fastForward(16_000)
      await isUnsure(page, values)
      await finish(page).click()
      await isSaved(page)
    })

    test('odświeżenie i zamknięcie karty w trakcie zapisu: nowa karta kończy ten sam zapis', async ({ page, context }) => {
      const { screen, write, count, before, isSaved } = await start(page)
      const sent = await onSave(page, (route) => route.fetch())
      const values = await write()
      await button(page).click()
      await expect.poll(count).toBe(before + 1)
      await page.reload()
      await isUnsure(page, values)
      const later = await context.newPage()
      await page.close()
      const again = await onSave(later, pass)
      await later.goto(screen)
      await isUnsure(later, values)
      await finish(later).click()
      await isSaved(later)
      expect(again).toEqual(sent)
    })

    test('dwie karty mają jeden szkic i jeden zapis', async ({ page, context }) => {
      const { screen, visit, write, savedTimes, isSaved } = await start(page)
      const second = await context.newPage()
      await visit(second)
      const values = await write()
      await expect.poll(() => typed(second)).toEqual(values)
      await onSave(page, loseAnswer)
      await button(page).click()
      await isUnsure(page, values)
      await isUnsure(second, values)
      await finish(second).click()
      await isSaved(second)
      await comeBack(page)
      await expect(alert(page)).toHaveCount(0)
      await page.goto(screen)
      await expect(page.locator('form, main').first()).toBeVisible()
      await savedTimes(1)
    })

    test('dwie karty klikają w tej samej chwili', async ({ page, context }) => {
      const { visit, write, savedTimes } = await start(page)
      const second = await context.newPage()
      await visit(second)
      const values = await write()
      await expect.poll(() => typed(second)).toEqual(values)
      const answered = context.waitForEvent('response', (response) => 'idempotency-key' in response.request().headers())
      await Promise.all([page, second].map((tab) => button(tab).evaluate((element: HTMLButtonElement) => element.click())))
      await answered
      await expect(page.getByRole('button', { name: /^(Zapisywanie|Sprawdzanie)…$/ })).toHaveCount(0)
      await expect(second.getByRole('button', { name: /^(Zapisywanie|Sprawdzanie)…$/ })).toHaveCount(0)
      await savedTimes(1)
    })

    test('odmowa: nic nie zapisano, wpisane zostaje i da się zapisać jeszcze raz', async ({ page }) => {
      const { write, savedTimes, isSaved } = await start(page)
      const values = await write()
      const sent = await onSave(page, (route, turn) => (turn > 1 ? pass(route) : refuse(409, 'SOME_RULE')(route)))
      await button(page).click()
      await expect(alert(page)).toContainText('Nie można zapisać')
      expect(await typed(page)).toEqual(values)
      for (const field of await fields(page).all()) await expect(field).toBeEnabled()
      await savedTimes(0)
      await checkScreen(page)
      await button(page).click()
      await isSaved(page)
      expect(sent).toHaveLength(2)
    })

    test('wygasłe logowanie przy pierwszym wysłaniu: nie zapisano, wpisane czeka', async ({ page }) => {
      const { write, savedTimes, isSaved } = await start(page)
      const values = await write()
      await onSave(page, (route, turn) => (turn > 1 ? pass(route) : refuse(401, 'UNAUTHORIZED')(route)))
      await button(page).click()
      await expect(alert(page)).toContainText('Wygasło logowanie')
      await expect(alert(page)).toContainText('Jeszcze nie zapisano.')
      expect(await typed(page)).toEqual(values)
      await savedTimes(0)
      await checkScreen(page)
      await button(page).click()
      await isSaved(page)
    })

    test('wygasłe logowanie przy powtórce nie udaje, że nic nie zapisano', async ({ page }) => {
      const { write, isSaved } = await start(page)
      const values = await write()
      const sent = await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : turn === 2 ? refuse(401, 'UNAUTHORIZED')(route) : pass(route)))
      await button(page).click()
      await isUnsure(page, values)
      await finish(page).click()
      await expect(alert(page)).toContainText('Zaloguj się')
      await isUnsure(page, values)
      await finish(page).click()
      await isSaved(page)
      expect(sent[2]).toEqual(sent[0])
    })

    if (fill) test('porzucone nie wraca', async ({ page }) => {
      const { screen, write, savedTimes, untouched } = await start(page)
      await write()
      await discard(page).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await checkScreen(page)
      await page.getByRole('dialog').getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
      await expect(page.getByText('Odrzucono zmiany.')).toBeVisible()
      expect(await typed(page)).toEqual(untouched)
      await page.goto(screen)
      await expect(button(page)).toBeVisible()
      expect(await typed(page)).toEqual(untouched)
      expect(await drafts(page)).toEqual([])
      await savedTimes(0)
    })

    if (fill) test('wpisane wraca po odświeżeniu i po zamknięciu karty, a zapisane już nie', async ({ page, context }) => {
      const { screen, visit, write, isSaved } = await start(page)
      const values = await write()
      await page.reload()
      await expect(page.getByText('Przywróciliśmy niezapisane zmiany')).toBeVisible()
      const later = await context.newPage()
      await page.close()
      await visit(later)
      await expect(later.getByText('Przywróciliśmy niezapisane zmiany')).toBeVisible()
      expect(await typed(later)).toEqual(values)
      await button(later).click()
      await isSaved(later)
      await later.goto(screen)
      await expect(later.locator('form, main').first()).toBeVisible()
      await expect(later.getByText('Przywróciliśmy niezapisane zmiany')).toHaveCount(0)
    })

    test('bez pamięci przeglądarki formularz działa dalej w tej karcie', async ({ page }) => {
      await page.addInitScript(() => {
        for (const name of ['getItem', 'setItem', 'removeItem', 'key'] as const) {
          Storage.prototype[name] = () => {
            throw new DOMException('closed', 'SecurityError')
          }
        }
      })
      const { write, isSaved } = await start(page)
      const sent = await onSave(page, (route, turn) => (turn > 1 ? pass(route) : loseAnswer(route)))
      const values = await write()
      await button(page).click()
      await isUnsure(page, values)
      await finish(page).click()
      await isSaved(page)
      expect(sent[1]).toEqual(sent[0])
    })

    if (someoneElse)
      test('ktoś zmienił dane w trakcie: najpierw człowiek to widzi, potem zapisuje swoje', async ({ page }) => {
        const { document, write, savedTimes, isSaved } = await start(page)
        const values = await write()
        await change(page.request, document, someoneElse)
        await button(page).click()
        if (row) {
          await expect(place(page).getByRole('status')).toContainText('Ktoś inny już to zrobił.')
          await expect(button(page)).toHaveCount(0)
          expect(await drafts(page)).toEqual([])
          return savedTimes(1)
        }
        await expect(page.getByRole('dialog').or(page.getByRole('alert'))).toContainText(/Ktoś zmienił|Dane zmieniły się/)
        expect(await typed(page)).toEqual(values)
        await savedTimes(1)
        await checkScreen(page)
        await page.getByRole('button', { name: /^Zapisz (moją zmianę|wybraną wartość)$/ }).or(button(page)).click()
        await isSaved(page, 2)
      })
  })
}
