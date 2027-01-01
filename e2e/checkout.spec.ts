import type { Page } from '@playwright/test'
import { clickTwice, comeBack, gate, loseAnswer, onSave, pass, refuse } from './network.ts'
import { breakReads, newOrder, readOrder } from './orders.ts'
import { expect, test } from './test.ts'

const order = (page: Page) => page.getByRole('button', { name: 'Zamów' })
const finish = (page: Page) => page.getByRole('button', { name: 'Sprawdź i dokończ' })
const giveUp = (page: Page) => page.getByRole('button', { name: 'Porzuć próbę' })
const price = (page: Page) => page.getByLabel('Cena (zł)')
const due = (page: Page) => page.getByLabel('Do zapłaty')
const placed = (page: Page) => page.getByText('Zamówienie przyjęte. Faktur')
const idOf = (page: Page) => page.url().split('/').at(-1) ?? ''
// The real API may answer before the invoice is ready.
const invoice = (amount: string) => new RegExp(`Faktur[aę] na ${amount}\\szł`)

test('ORD-01 klient widzi cenę po rabacie i dostaje fakturę na tę samą kwotę', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('45,01')
  await page.getByLabel('Rabat').selectOption('50%')
  await expect(due(page)).toHaveText('22,51 zł')
  await order(page).click()
  await expect(placed(page)).toHaveText(invoice('22,51'))
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
  await expect(page.getByText(invoice('22,51'))).toBeVisible()
})

test('ORD-02 zgubiona odpowiedź: ekran mówi, że nie wie, a powtórka nie zamawia drugi raz', async ({ page }) => {
  await page.goto('/')
  const sent = await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : pass(route)))
  await price(page).fill('100')
  await order(page).click()
  await expect(page.getByRole('alert')).toContainText('nie zapłacisz drugi raz')
  await expect(price(page)).toBeDisabled()
  const read = page.waitForResponse((response) => response.url().endsWith(idOf(page)) && response.ok())
  await comeBack(page)
  await read
  await expect(page.getByRole('heading')).toHaveText('Nowe zamówienie')
  await finish(page).click()
  await expect(placed(page)).toBeVisible()
  expect(sent[1]).toEqual(sent[0])
  expect(await readOrder(page.request, idOf(page))).toMatchObject({ amountCents: 10_000, version: '1.0' })
})

test('ORD-03 zła kwota ma podpowiedź i nie da się jej zamówić, także Enterem', async ({ page }) => {
  await page.goto('/')
  const sent = await onSave(page, pass)
  for (const text of ['abc', '0', '-5', '12,345']) {
    await price(page).fill(text)
    await expect(price(page)).toHaveAccessibleDescription('Podaj kwotę, na przykład 45,50.')
    await expect(order(page)).toBeDisabled()
    await price(page).press('Enter')
  }
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  expect(sent).toEqual([])
})

test('ORD-04 po błędzie wyceny klient może policzyć cenę jeszcze raz', async ({ page }) => {
  let isBroken = true
  await page.route('**/api/orders/quote', (route) => (isBroken ? refuse(503, 'DOWN')(route) : pass(route)))
  await page.goto('/')
  await price(page).fill('100')
  await expect(page.getByRole('alert')).toContainText('Nie udało się policzyć ceny.')
  await expect(order(page)).toBeDisabled()
  isBroken = false
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(due(page)).toHaveText('100,00 zł')
  await expect(order(page)).toBeEnabled()
})

test('ORD-05 zajęty numer zamówienia prowadzi tylko do nowego zamówienia', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  await newOrder(page.request, idOf(page), 5_000)
  await order(page).click()
  await expect(page.getByRole('alert')).toContainText(/Nowej ceny nie zapisano, zacznij nowe\. Faktur[aę] na 50,00\szł/)
  await expect(page.getByRole('button')).toHaveText(['Nowe zamówienie'])
})

test('ORD-06 dwa kliknięcia zamawiają raz', async ({ page }) => {
  await page.goto('/')
  const sent = await onSave(page, pass)
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  await clickTwice(page, 'Zamów')
  await expect(placed(page)).toBeVisible()
  expect(sent).toHaveLength(1)
})

test('ORD-07 nie da się zamówić, gdy cena się liczy, a spóźniona wycena nie wraca', async ({ page }) => {
  await page.goto('/')
  const sent = await onSave(page, pass)
  const late = gate()
  await page.route('**/api/orders/quote', async (route) => {
    if (route.request().postDataJSON().amountCents === 10_000) await late.opened
    await route.continue().catch(() => undefined)
  })
  await price(page).fill('100')
  await expect(page.getByText('Czekamy na cenę do zapłaty')).toBeVisible()
  await expect(order(page)).toBeDisabled()
  await price(page).press('Enter')
  await price(page).fill('200')
  await expect(due(page)).toHaveText('200,00 zł')
  late.open()
  await page.waitForTimeout(300)
  await expect(due(page)).toHaveText('200,00 zł')
  expect(sent).toEqual([])
})

test('ORD-08 nowe zamówienie zaczyna się od pustej ceny i ma nowy numer', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await page.getByLabel('Rabat').selectOption('50%')
  await order(page).click()
  await expect(placed(page)).toBeVisible()
  const first = page.url()
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  await expect(price(page)).toHaveValue('')
  await expect(page.getByLabel('Rabat')).toHaveValue('0')
  await expect(due(page)).toHaveText('—')
  expect(page.url()).not.toBe(first)
})

test('ORD-09 „przyjęte” widać tylko przy zamówieniu, które powstało z tego formularza', async ({ page }) => {
  await page.goto(`/checkout/${await newOrder(page.request)}`)
  await expect(page.getByRole('heading')).toHaveText('To zamówienie już jest')
  await expect(page.getByRole('status')).toContainText(invoice('100,00'))
})

test('ORD-10 zamówienie doszło, a potem ktoś je usunął: ekran to mówi i prowadzi tylko do nowego', async ({ page }) => {
  await page.goto('/')
  await onSave(page, (route, turn) => (turn === 1 ? route.abort() : refuse(410, 'GONE')(route)))
  await price(page).fill('100')
  await order(page).click()
  await finish(page).click()
  await expect(page.getByRole('alert')).toContainText('Zamówienie doszło, ale ktoś je potem usunął.')
  await expect(page.getByRole('button')).toHaveText(['Nowe zamówienie'])
})

test('ORD-11 bez sieci nic nie udaje zamówienia, a po jej powrocie powstaje jedno', async ({ page, context }) => {
  await page.goto('/')
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  await context.setOffline(true)
  await order(page).click()
  await expect(finish(page)).toBeVisible()
  await expect(page.getByText('Zamówienie przyjęte')).toHaveCount(0)
  await context.setOffline(false)
  await finish(page).click()
  await expect(placed(page)).toBeVisible()
  expect(await readOrder(page.request, idOf(page))).toMatchObject({ version: '1.0' })
})

test('ORD-12 odmowa: cena zostaje i można spróbować ponownie', async ({ page }) => {
  await page.goto('/')
  await onSave(page, (route, turn) => (turn === 1 ? refuse(403, 'FORBIDDEN')(route) : pass(route)))
  await price(page).fill('100')
  await order(page).click()
  await expect(page.getByRole('alert')).toContainText('Nie zamówiono. Nie masz prawa')
  await expect(price(page)).toHaveValue('100')
  await order(page).click()
  await expect(placed(page)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('ORD-13 wyjście w trakcie wysyłania nie twierdzi, że zamówienia nie ma', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('50')
  await order(page).click()
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  const slow = gate()
  await onSave(page, async (route) => {
    await slow.opened
    await pass(route)
  })
  await price(page).fill('100')
  await order(page).click()
  await expect(page.getByText('Wysyłam zamówienie…')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toContainText('Nie wiemy jeszcze, czy zamówienie doszło.')
  slow.open()
  await expect(page.getByRole('dialog')).toContainText('Zostań, żeby zobaczyć wynik.')
  await page.getByRole('dialog').getByRole('button', { name: 'Zostań' }).click()
  await expect(placed(page)).toBeVisible()
})

test('ORD-14 powrót do dawnej ceny czeka na świeżą wycenę, a po zamówieniu nic się już nie wycenia', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await expect(due(page)).toHaveText('100,00 zł')
  await page.getByLabel('Rabat').selectOption('10%')
  await expect(due(page)).toHaveText('90,00 zł')
  const late = gate()
  let quotes = 0
  await page.route('**/api/orders/quote', async (route) => {
    quotes += 1
    await late.opened
    await pass(route)
  })
  await page.getByLabel('Rabat').selectOption('0%')
  await expect(page.getByText('Czekamy na cenę do zapłaty')).toBeVisible()
  await expect(order(page)).toBeDisabled()
  late.open()
  await order(page).click()
  await expect(placed(page)).toBeVisible()
  const before = quotes
  await comeBack(page)
  await page.waitForTimeout(300)
  expect(quotes).toBe(before)
})

test('ORD-15 zajęty numer i nieudany odczyt: ekran nie każe poprawiać ceny i prowadzi do nowego zamówienia', async ({ page }) => {
  await page.goto('/')
  await price(page).fill('100')
  await expect(order(page)).toBeEnabled()
  await newOrder(page.request, idOf(page), 5_000)
  let isBroken = true
  await page.route(`**/api/orders/${idOf(page)}`, (route) => (isBroken ? refuse(503, 'DOWN')(route) : pass(route)))
  await order(page).click()
  await expect(page.getByRole('heading')).toHaveText('To zamówienie już było')
  await expect(page.getByRole('button')).toHaveText(['Wczytaj ponownie', 'Nowe zamówienie'])
  isBroken = false
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(page.getByText(invoice('50,00'))).toBeVisible()
})

test('ORD-16 kwota ponad limit ma własny powód, a zły numer w adresie zaczyna nowe zamówienie', async ({ page }) => {
  await page.goto(`/checkout/${'x'.repeat(129)}`)
  await expect(page).toHaveURL(/\/checkout\/[\da-f-]{36}$/)
  await price(page).fill('30000000')
  await expect(price(page)).toHaveAccessibleDescription(/^Najwyżej 21\s474\s836,47\szł\.$/)
})

test('ORD-17 nieaktywny przycisk wygląda na nieaktywny', async ({ page }) => {
  await page.goto('/')
  await expect(order(page)).toBeDisabled()
  await expect(order(page)).toHaveCSS('opacity', '0.5')
})

test('ORD-18 wyjście, gdy nie wiadomo: po powrocie ekran pamięta cenę i kończy to samo zamówienie', async ({ page }) => {
  await page.goto(`/checkout/${await newOrder(page.request)}`)
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  const sent = await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : pass(route)))
  await price(page).fill('100,50')
  await page.getByLabel('Rabat').selectOption('10%')
  await order(page).click()
  await expect(finish(page)).toBeVisible()
  await page.goBack()
  await page.getByRole('dialog').getByRole('button', { name: 'Wyjdź' }).click()
  await expect(page.getByRole('heading')).toHaveText('To zamówienie już jest')
  await page.goForward()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy, czy zamówienie doszło.')
  await expect(price(page)).toHaveValue('100,50')
  await expect(page.getByLabel('Rabat')).toHaveValue('10')
  await finish(page).click()
  await expect(placed(page)).toHaveText(invoice('90,45'))
  expect(sent[1]).toEqual(sent[0])
})

test('ORD-19 wybrany sam rabat też nie przepada bez pytania', async ({ page }) => {
  await page.goto(`/checkout/${await newOrder(page.request)}`)
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  await page.getByLabel('Rabat').selectOption('50%')
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/^Zamówienie nie jest złożone\./)
})

async function placeOrder(page: Page) {
  await page.goto('/')
  await price(page).fill('100')
  await order(page).click()
  await expect(placed(page)).toBeVisible()
}

test('ORD-20 przyjęte zamówienie, które ktoś usunął: ekran to mówi, także po powrocie, i nie otwiera formularza', async ({ page }) => {
  await placeOrder(page)
  await breakReads(page, idOf(page), 404)
  await comeBack(page)
  await expect(page.getByRole('heading')).toHaveText('Zamówienie usunięte')
  await expect(page.getByRole('button')).toHaveText(['Nowe zamówienie'])
  await page.getByRole('button', { name: 'Nowe zamówienie' }).click()
  await expect(price(page)).toHaveValue('')
  await page.goBack()
  await expect(page.getByRole('heading')).toHaveText('Zamówienie usunięte')
})

test('ORD-21 nieudane odświeżenie nie podważa przyjętego zamówienia', async ({ page }) => {
  await placeOrder(page)
  await breakReads(page, idOf(page), 503)
  const read = page.waitForResponse((response) => response.status() === 503)
  await comeBack(page)
  await read
  await page.waitForTimeout(300)
  await expect(placed(page)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('ORD-22 serwer stale zwraca błąd: można porzucić próbę, poprawić cenę i zamówić pod tym samym numerem', async ({ page }) => {
  await page.goto('/')
  let isBroken = true
  const sent = await onSave(page, (route) => (isBroken ? refuse(500, 'FAIL')(route) : pass(route)))
  await price(page).fill('100')
  await order(page).click()
  await finish(page).click()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy, czy zamówienie doszło.')
  await giveUp(page).click()
  await expect(price(page)).toHaveValue('100')
  await price(page).fill('90')
  isBroken = false
  await order(page).click()
  await expect(placed(page)).toHaveText(invoice('90,00'))
  expect(sent[1]).toEqual(sent[0])
  expect(sent[2]?.['id']).not.toBe(sent[0]?.['id'])
  expect(sent[2]?.['body']).toMatchObject({ orderId: idOf(page) })
})

test('ORD-23 porzucona próba, która jednak doszła: dopóki nie wiadomo, formularz czeka, a potem widać to zamówienie', async ({ page }) => {
  await page.goto('/')
  const sent = await onSave(page, loseAnswer)
  await price(page).fill('100')
  await order(page).click()
  await expect(giveUp(page)).toBeVisible()
  const slow = gate()
  await page.route(`**/api/orders/${idOf(page)}`, async (route) => {
    await slow.opened
    await pass(route)
  })
  await giveUp(page).click()
  await expect(page.getByText('Sprawdzam, czy zamówienie doszło…')).toBeVisible()
  await expect(price(page)).toBeDisabled()
  slow.open()
  await expect(placed(page)).toHaveText(invoice('100,00'))
  expect(sent).toHaveLength(1)
})

test('ORD-24 wygasłe logowanie przy sprawdzaniu nic nie mówi o pierwszej próbie', async ({ page }) => {
  await page.goto('/')
  await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : refuse(401, 'UNAUTHORIZED')(route)))
  await price(page).fill('100')
  await order(page).click()
  await finish(page).click()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy, czy zamówienie doszło. Wygasło logowanie.')
  await expect(price(page)).toBeDisabled()
  await giveUp(page).click()
  await expect(placed(page)).toHaveText(invoice('100,00'))
})

test('ORD-25 porzucona próba, a pod tym numerem jest zamówienie z inną ceną: ekran nie mówi, że to nowe przyjęto', async ({ page }) => {
  await page.goto('/')
  await onSave(page, refuse(503, 'DOWN'))
  await price(page).fill('100')
  await order(page).click()
  await expect(giveUp(page)).toBeVisible()
  await newOrder(page.request, idOf(page), 5_000)
  await giveUp(page).click()
  await expect(page.getByRole('heading')).toHaveText('To zamówienie już jest')
  await expect(page.getByRole('status')).toContainText(invoice('50,00'))
})

test('ORD-26 za dużo prób naraz: ekran każe odczekać', async ({ page }) => {
  await page.goto('/')
  await onSave(page, refuse(429, 'TOO_MANY_REQUESTS'))
  await price(page).fill('100')
  await order(page).click()
  await expect(page.getByRole('alert')).toHaveText('Nie zamówiono. Za dużo prób naraz. Odczekaj chwilę i spróbuj ponownie.')
})
