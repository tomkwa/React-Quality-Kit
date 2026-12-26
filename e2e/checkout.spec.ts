import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { accidents, drafts, onSave } from './accidents.ts'
import { expect, test } from './test.ts'

const order = (page: Page) => page.getByRole('button', { name: 'Zamów' })
// The real API may answer before the invoice is ready.
const invoice = (amount: string) => new RegExp(`Faktur[aę] na ${amount}\\szł`)
const price = (page: Page) => page.getByLabel('Cena (zł)')

accidents('nowe zamówienie', {
  open: () => {
    const orderId = randomUUID()
    return Promise.resolve({ screen: `/checkout/${orderId}`, document: `/orders/${orderId}` })
  },
  fill: (page) => price(page).fill('45,01'),
  submit: 'Zamów',
  saved: { amountCents: 4501 },
  done: /^Zamówienie przyjęte\. /,
})

test('ORD-01 klient widzi cenę po rabacie i dostaje fakturę na tę samą kwotę', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('45,01')
  await page.getByLabel('Rabat').selectOption('50%')
  await expect(page.getByLabel('Do zapłaty')).toHaveText('22,51 zł')
  await order(page).click()
  await expect(page.getByText('Zamówienie przyjęte. Faktur')).toHaveText(invoice('22,51'))
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
  await expect(page.getByText(invoice('22,51'))).toBeVisible()
})

test('ORD-02 numer zamówienia jest w adresie, więc nowe otwarcie strony wraca do niedokończonego', async ({ page, context }) => {
  const sent = await onSave(page, (route) => route.abort())
  await page.goto('/')
  await price(page).fill('100')
  const address = page.url()
  await order(page).click()
  await expect(page.getByRole('alert')).toContainText('nie zapłacisz drugi raz')
  const again = await context.newPage()
  await page.close()
  await again.goto('/')
  await expect(again).toHaveURL(address)
  await expect(price(again)).toHaveValue('100')
  const repeated = await onSave(again, (route) => route.continue())
  await again.getByRole('button', { name: 'Sprawdź i dokończ' }).click()
  await expect(again.getByText('Zamówienie przyjęte.', { exact: false }).last()).toBeVisible()
  expect(repeated).toEqual(sent)
})

test('ORD-03 zła kwota ma podpowiedź i nie da się jej zamówić', async ({ page }) => {
  await page.goto('/')
  const sent = await onSave(page, (route) => route.continue())
  await price(page).fill('abc')
  await expect(price(page)).toHaveAccessibleDescription('Podaj kwotę, na przykład 45,50.')
  await expect(price(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(order(page)).toBeDisabled()
  await price(page).press('Enter')
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  expect(sent).toEqual([])
})

test('ORD-04 po błędzie wyceny klient może policzyć cenę jeszcze raz', async ({ page }) => {
  let broken = true
  await page.route('**/api/orders/quote', (route) => (broken ? route.fulfill({ status: 503 }) : route.continue()))
  await page.goto('/')
  await price(page).fill('100')
  const again = page.getByRole('button', { name: 'Policz ponownie' })
  await expect(again).toBeVisible({ timeout: 15_000 })
  broken = false
  await again.click()
  await expect(page.getByLabel('Do zapłaty')).toHaveText('100,00 zł')
  await expect(order(page)).toBeEnabled()
})

test('ORD-05 zajęty numer zamówienia prowadzi tylko do nowego zamówienia', async ({ page, context }) => {
  await page.goto('/')
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  const orderId = page.url().split('/').at(-1)
  await page.request.post('/api/orders', { headers: { 'Idempotency-Key': randomUUID() }, data: { orderId, amountCents: 5_000 } })
  await order(page).click()
  await expect(page.getByRole('alert')).toContainText(/Nowej ceny nie zapisano, zacznij nowe\. Faktur[aę] na 50,00\szł/)
  await expect(page.getByRole('button')).toHaveText(['Nowe zamówienie'])
  await expect.poll(() => drafts(page)).toEqual([])
  const address = page.url()
  await page.reload()
  await expect(page.getByRole('status')).toContainText('Pod tym numerem jest już zamówienie.')
  await expect(page.getByText('Zamówienie przyjęte')).toHaveCount(0)
  const later = await context.newPage()
  await later.goto('/')
  await expect(price(later)).toHaveValue('')
  expect(later.url()).not.toBe(address)
})

test('ORD-07 nie da się zamówić, gdy cena do zapłaty jeszcze się liczy', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  const sent = await onSave(page, (route) => route.continue())
  let answer = () => {}
  await page.route('**/api/orders/quote', async (route) => {
    await new Promise<void>((resolve) => (answer = resolve))
    await route.continue()
  })
  await price(page).fill('200')
  await expect(order(page)).toBeDisabled()
  await expect(page.getByText('Czekamy na cenę do zapłaty')).toBeVisible()
  await price(page).press('Enter')
  answer()
  await expect(page.getByLabel('Do zapłaty')).toHaveText('200,00 zł')
  await expect(order(page)).toBeEnabled()
  expect(sent).toEqual([])
})

test('ORD-08 nowe zamówienie zaczyna się od pustej ceny i ma nowy numer', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await page.getByLabel('Rabat').selectOption('50%')
  await order(page).click()
  const first = page.url()
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  await expect(price(page)).toHaveValue('')
  await expect(page.getByLabel('Rabat')).toHaveValue('0')
  await expect(page.getByLabel('Do zapłaty')).toHaveText('—')
  expect(page.url()).not.toBe(first)
  await price(page).fill('70')
  await order(page).click()
  await expect(page.getByText(invoice('70,00'))).toBeVisible()
})

test('ORD-14 szkic z polami, których formularz już nie ma, nie zatrzymuje strony głównej', async ({ page }) => {
  await page.goto('/')
  const old = randomUUID()
  await page.evaluate((id) => {
    const draft = { version: null, base: { gift: '' }, mine: { gift: 'tak' }, sent: null, at: Date.now() }
    localStorage.setItem(`draft::orders/${id}/new`, JSON.stringify(draft))
  }, old)
  await page.goto('/')
  await expect(price(page)).toHaveValue('')
  expect(page.url()).not.toContain(old)
  await page.goto(`/checkout/${old}`)
  await expect(price(page)).toHaveValue('')
  await expect.poll(() => drafts(page)).toEqual([])
})

test('ORD-15 „przyjęte” widać tylko przy zamówieniu, które powstało z tego formularza', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await order(page).click()
  await expect(page.getByRole('heading')).toHaveText('Zamówienie przyjęte')
  const orderId = page.url().split('/').at(-1)
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
  await page.getByLabel('Notatka').fill('Niezapisana')
  await page.goBack()
  await expect(page.getByRole('heading')).toHaveText('Zamówienie przyjęte')
  await page.goto(`/checkout/${orderId}`)
  await expect(page.getByRole('heading')).toHaveText('To zamówienie już jest')
  await expect(page.getByRole('status')).toContainText(invoice('100,00'))
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  await expect(price(page)).toHaveValue('')
})

test('ORD-18 zamówienie przyjęte, a potem usunięte: ekran mówi jedno i drugie i pozwala zacząć od nowa', async ({ page }) => {
  await page.goto('/')
  await onSave(page, (route, turn) => (turn === 1 ? route.abort() : route.fulfill({ status: 410, json: { error: 'GONE' } })))
  await price(page).fill('100')
  await order(page).click()
  await page.getByRole('button', { name: 'Sprawdź i dokończ' }).click()
  await expect(page.getByText('Zapisano zamówienie, ale tego już nie ma.')).toBeVisible()
  expect(await drafts(page)).toEqual([])
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(price(page)).toHaveValue('')
})

test('UI-01 na iPadzie każdy przycisk i pole ma co najmniej 44 px', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'Dotyczy ekranów dotykowych.')
  await page.goto('/')
  const controls = page.locator('button, input, select')
  await expect(controls).toHaveCount(3)
  for (const control of await controls.all()) {
    const box = await control.boundingBox()
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44)
  }
})
