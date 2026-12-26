import { randomUUID } from 'node:crypto'
import type { APIRequestContext, Page } from '@playwright/test'
import { accidents, change, comeBack, drafts, gate, loseAnswer, onSave } from './accidents.ts'
import { checkScreen, expect, test } from './test.ts'

async function newOrder(request: APIRequestContext) {
  const orderId = randomUUID()
  const answer = await request.post('/api/orders', { headers: { 'Idempotency-Key': randomUUID() }, data: { orderId, amountCents: 10_000 } })
  expect(answer.status()).toBe(200)
  return { screen: `/orders/${orderId}`, document: `/orders/${orderId}` }
}

// Really fills the memory of the browser, down to the last character.
const fillMemory = (page: Page, key: string, [before, after]: [string, string] = ['', '']) =>
  page.evaluate(
    ([name, start, end]) => {
      let text = ''
      for (let size = 2 ** 23; size >= 1; size /= 2) {
        try {
          localStorage.setItem(name, start + text + 'x'.repeat(size) + end)
          text += 'x'.repeat(size)
        } catch {}
      }
    },
    [key, before, after] as const,
  )

accidents('notatka', {
  open: newOrder,
  fill: (page) => page.getByLabel('Notatka').fill('Zadzwonić przed dostawą'),
  submit: 'Zapisz notatkę',
  saved: { note: 'Zadzwonić przed dostawą' },
  someoneElse: { method: 'PUT', path: '/note', data: { note: 'Adres do poprawy' } },
})

test('ORD-10 notatka dłuższa niż 500 znaków ma podpowiedź i nie da się jej zapisać', async ({ page }) => {
  await page.goto((await newOrder(page.request)).screen)
  await page.getByLabel('Notatka').fill('ą'.repeat(501))
  await expect(page.getByLabel('Notatka')).toHaveAccessibleDescription('Skróć notatkę o 1 zn.')
  await expect(page.getByLabel('Notatka')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('button', { name: 'Zapisz notatkę' })).toBeDisabled()
  await page.getByLabel('Notatka').fill('ą'.repeat(500))
  await expect(page.getByRole('button', { name: 'Zapisz notatkę' })).toBeEnabled()
  await expect(page.getByLabel('Notatka')).toHaveAttribute('aria-invalid', 'false')
})

test('ORD-11 nieznane zamówienie nie udaje pustego', async ({ page }) => {
  await page.goto(`/orders/${randomUUID()}`)
  await expect(page.getByRole('alert')).toContainText('Nie ma tu nic do pokazania.')
  await expect(page.getByRole('button')).toHaveText(['Wczytaj ponownie'])
})

test('ORD-12 szkice znikają po 7 dniach i przy zmianie osoby', async ({ page }) => {
  const [mine, old] = [await newOrder(page.request), await newOrder(page.request)]
  await page.goto(mine.screen)
  await page.evaluate(
    ([current, forgotten]) => {
      const draft = (note: string, days: number) => JSON.stringify({ version: '1.0', base: { note: '' }, mine: { note }, sent: null, at: Date.now() - days * 86_400_000 })
      localStorage.setItem(`draft::${current}/note`, draft('wczorajsza', 6.9))
      localStorage.setItem(`draft::${forgotten}/note`, draft('stara', 7.1))
      localStorage.setItem(`draft:kasia:${current}/note`, draft('cudza', 0))
    },
    [mine.document.slice(1), old.document.slice(1)],
  )
  await page.reload()
  await expect(page.getByLabel('Notatka')).toHaveValue('wczorajsza')
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([`draft::${mine.document.slice(1)}/note`])
})

test('ORD-13 gdy ktoś zapisał to samo, szkic znika i nie wraca po następnej zmianie', async ({ page }) => {
  const { screen, document } = await newOrder(page.request)
  const someoneWrites = (note: string) => change(page.request, document, { method: 'PUT', path: '/note', data: { note } })
  const note = page.getByLabel('Notatka')
  await page.goto(screen)
  await note.fill('Zadzwonić')
  await someoneWrites('Zadzwonić')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByText('Brak niezapisanych zmian')).toBeVisible()
  expect(await drafts(page)).toEqual([])
  await someoneWrites('Nie dzwonić')
  await comeBack(page)
  await expect(note).toHaveValue('Nie dzwonić')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('ORD-16 pełna pamięć: najpierw znikają stare szkice, a wpisane przeżywa odświeżenie', async ({ page }) => {
  await page.goto((await newOrder(page.request)).screen)
  const note = page.getByLabel('Notatka')
  await note.fill('krótka')
  await fillMemory(page, 'draft::orders/dawne/note', ['{"version":"1.0","base":{"note":""},"mine":{"note":"', '"},"sent":null,"at":0}'])
  await note.fill('ą'.repeat(400))
  await expect(page.getByText('Masz niezapisane zmiany')).toBeVisible()
  await page.reload()
  await expect(note).toHaveValue('ą'.repeat(400))
})

test('ORD-17 pełna pamięć bez starych szkiców: starszy tekst nie wraca, a człowiek wie, że karty nie wolno zamknąć', async ({ page }) => {
  await page.goto((await newOrder(page.request)).screen)
  const note = page.getByLabel('Notatka')
  await note.fill('krótka')
  await fillMemory(page, 'cos-innego')
  await note.fill('ą'.repeat(400))
  await expect(page.getByText('Niezapisane · nie zamykaj tej karty')).toBeVisible()
  expect(await drafts(page)).toEqual([])
  const sent = await onSave(page, (route, turn) => (turn > 1 ? route.continue() : loseAnswer(route)))
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByRole('alert')).toContainText('Nie odświeżaj ani nie zamykaj tej karty')
  await checkScreen(page)
  await page.getByRole('button', { name: 'Sprawdź i dokończ' }).click()
  await expect(page.getByText(/^Zapisano notatkę/)).toBeVisible()
  expect(sent[1]).toEqual(sent[0])
  await note.fill('ę'.repeat(400))
  const asked = page.waitForEvent('dialog')
  const reloaded = page.reload()
  const question = await asked
  expect(question.type()).toBe('beforeunload')
  await question.accept()
  await reloaded
  await expect(note).toHaveValue('ą'.repeat(400))
})

test('ORD-19 za długiej notatki nie da się wysłać także z okna wyboru', async ({ page }) => {
  const { screen, document } = await newOrder(page.request)
  const dialog = page.getByRole('dialog')
  const save = dialog.getByRole('button', { name: 'Zapisz wybraną wartość' })
  await page.goto(screen)
  await page.getByLabel('Notatka').fill('ą'.repeat(501))
  await change(page.request, document, { method: 'PUT', path: '/note', data: { note: 'Od Ani' } })
  await comeBack(page)
  await page.getByRole('button', { name: 'Wybierz wartość' }).click()
  await expect(save).toBeDisabled()
  await expect(dialog.getByRole('alert')).toHaveText('Skróć notatkę o 1 zn.')
  await dialog.getByRole('radio', { name: /Użyj zapisanej wartości/ }).check()
  await save.click()
  await expect(page.getByLabel('Notatka')).toHaveValue('Od Ani')
})

test('ORD-20 gdy zamówienia już nie ma, człowiek widzi swój niezapisany tekst i może go skopiować', async ({ page }) => {
  await page.goto((await newOrder(page.request)).screen)
  await page.getByLabel('Notatka').fill('Długi tekst,\nktórego szkoda')
  await page.route('**/api/orders/**', (route) => route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } }))
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByRole('alert')).toContainText('Nie ma tu nic do pokazania.')
  await expect(page.getByRole('definition')).toHaveText('Długi tekst,\nktórego szkoda')
  await expect(page.getByRole('term')).toHaveText('Notatka')
  await page.reload()
  await expect(page.getByRole('definition')).toBeVisible()
})

test('ORD-21 chwilowy błąd serwera przy wczytywaniu mija sam, a odmowę widać od razu', async ({ page }) => {
  const { screen, document } = await newOrder(page.request)
  let status = 503
  await page.route(`**/api${document}`, (route) => (status === 200 ? route.continue() : route.fulfill({ status, json: { error: 'X' } })))
  const failed = page.waitForResponse((response) => response.status() === 503)
  await page.goto(screen)
  await failed
  status = 200
  await expect(page.getByLabel('Notatka')).toBeVisible()
  status = 403
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Nie udało się wczytać danych.')
})

test('ORD-22 spóźniony odczyt sprzed zapisu nie cofa tego, co zapisano', async ({ page }) => {
  const { screen, document } = await newOrder(page.request)
  const note = page.getByLabel('Notatka')
  await page.goto(screen)
  await expect(note).toHaveValue('')
  const [old, late] = [gate(), gate()]
  await page.route(`**/api${document}`, async (route) => {
    const response = await route.fetch({ maxRetries: 3 })
    old.open()
    await late.opened
    await route.fulfill({ response })
  }, { times: 1 })
  await comeBack(page)
  await old.opened
  await note.fill('Nowa')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByText(/^Zapisano notatkę/)).toBeVisible()
  late.open()
  await page.waitForTimeout(300)
  await expect(note).toHaveValue('Nowa')
  await expect(page.getByText(/^Zapisano notatkę/)).toBeVisible()
})

const memory = (page: Page) => page.evaluate(() => Object.values(localStorage).join())

test('ORD-23 karta, która jeszcze nie wie o zapisie z drugiej karty, nie gubi jego numeru', async ({ page }) => {
  const { screen, document } = await newOrder(page.request)
  const note = page.getByLabel('Notatka')
  await page.goto(screen)
  await expect(note).toHaveValue('')
  await page.evaluate((name) => {
    const sent = { id: '00000000-0000-4000-8000-000000000001', values: { note: 'wysłana' } }
    localStorage.setItem(`draft::${name}/note`, JSON.stringify({ version: '1.0', base: { note: '' }, mine: { note: 'wysłana' }, sent, at: Date.now() }))
  }, document.slice(1))
  await note.pressSequentially('x')
  expect(await memory(page)).toContain('00000000-0000-4000-8000-000000000001')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('button', { name: 'Sprawdź i dokończ' })).toBeVisible()
  await expect(note).toHaveValue('wysłana')
})

test('ORD-24 spóźniona odpowiedź w jednej karcie nie kasuje tego, co człowiek pisze już w drugiej', async ({ page, context }) => {
  const { screen } = await newOrder(page.request)
  const second = await context.newPage()
  for (const tab of [page, second]) await tab.goto(screen)
  const late = gate()
  await onSave(page, async (route) => {
    const response = await route.fetch()
    await late.opened
    await route.fulfill({ response })
  })
  await page.getByLabel('Notatka').fill('pierwsza')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await second.getByRole('button', { name: 'Sprawdź i dokończ' }).click()
  await expect(second.getByText(/^Zapisano notatkę/)).toBeVisible()
  await second.getByLabel('Notatka').fill('druga')
  late.open()
  await expect(page.getByRole('button', { name: 'Zapisywanie…' })).toHaveCount(0)
  await expect(page.getByLabel('Notatka')).toHaveValue('druga')
  expect(await memory(second)).toContain('druga')
  await second.reload()
  await expect(second.getByLabel('Notatka')).toHaveValue('druga')
})

test('ORD-25 zepsuty wpis w pamięci przeglądarki nie psuje ekranu', async ({ page }) => {
  const { screen, document } = await newOrder(page.request)
  await page.goto(screen)
  const good = { version: '1.0', base: { note: '' }, mine: { note: 'x' }, sent: null, at: Date.now() }
  const broken = [{ at: good.at }, { ...good, mine: { note: 5 } }, { ...good, base: null }, { ...good, sent: { id: 1 } }, { ...good, version: 1 }, 'x', null]
  await page.evaluate(
    ([names, values]) => values.forEach((value, index) => localStorage.setItem(`draft::${names[index] ?? `orders/${index}`}/note`, JSON.stringify(value))),
    [[document.slice(1)], broken] as const,
  )
  await page.reload()
  await expect(page.getByLabel('Notatka')).toHaveValue('')
  expect(await drafts(page)).toEqual([])
})

test('ORD-26 zmiana osoby kasuje też szkic, który żył tylko w tej karcie', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('closed', 'QuotaExceededError')
    }
  })
  await page.goto((await newOrder(page.request)).screen)
  const note = page.getByLabel('Notatka')
  await note.fill('tajne')
  await page.evaluate(async (path) => {
    const { openDrafts } = await import(path)
    openDrafts('kasia')
    openDrafts('')
  }, '/src/integrations/drafts.ts')
  await expect(note).toHaveValue('')
})

test('ORD-27 niezapisaną notatkę widać na innym ekranie i jednym przyciskiem można do niej wrócić', async ({ page }) => {
  const { screen } = await newOrder(page.request)
  await page.goto(screen)
  await page.getByLabel('Notatka').fill('Zadzwonić')
  await expect(page.getByRole('button', { name: /^Niezapisany tekst/ })).toHaveCount(0)
  await page.goto('/')
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
  await checkScreen(page)
  await page.getByRole('button', { name: 'Niezapisany tekst · 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Przejdź' }).click()
  await expect(page).toHaveURL(screen)
  await expect(page.getByLabel('Notatka')).toHaveValue('Zadzwonić')
})
