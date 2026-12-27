import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { clickTwice, comeBack, gate, loseAnswer, newOrder, onSave, pass, readOrder, refuse, someoneNotes } from './network.ts'
import { expect, test } from './test.ts'

const note = (page: Page) => page.getByLabel('Notatka', { exact: true })
const save = (page: Page) => page.getByRole('button', { name: 'Zapisz notatkę' })
const finish = (page: Page) => page.getByRole('button', { name: 'Sprawdź i dokończ' })
const saved = (page: Page) => page.getByText('Zapisano notatkę.')
const alert = (page: Page) => page.getByRole('alert')

async function open(page: Page) {
  const orderId = await newOrder(page.request)
  await page.goto(`/orders/${orderId}`)
  await expect(note(page)).toHaveValue('')
  return orderId
}

async function openFromCheckout(page: Page) {
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('100')
  await page.getByRole('button', { name: 'Zamów' }).click()
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
  await expect(note(page)).toHaveValue('')
}

async function leaveAndReturn(page: Page) {
  await page.goBack()
  await page.getByRole('dialog').getByRole('button', { name: 'Wyjdź' }).click()
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
}

test('NOTE-01 notatka zapisuje się, a dalsze pisanie zabiera „Zapisano”', async ({ page }) => {
  const orderId = await open(page)
  await expect(save(page)).toBeDisabled()
  await note(page).fill('Zadzwonić')
  await save(page).click()
  await expect(saved(page)).toBeVisible()
  expect(await readOrder(page.request, orderId)).toMatchObject({ note: 'Zadzwonić', version: '2.0' })
  await note(page).fill('Zadzwonić jutro')
  await expect(saved(page)).toHaveCount(0)
  await expect(page.getByText('Masz niezapisane zmiany.')).toBeVisible()
})

test('NOTE-02 zgubiona odpowiedź: ekran mówi, że nie wie, a powtórka wysyła to samo', async ({ page }) => {
  const orderId = await open(page)
  const sent = await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : pass(route)))
  await note(page).fill('Zadzwonić')
  await save(page).click()
  await expect(alert(page)).toContainText('Nie wiemy, czy notatka się zapisała.')
  await expect(note(page)).not.toBeEditable()
  await comeBack(page)
  await expect(alert(page)).toContainText('Nie wiemy, czy notatka się zapisała.')
  await finish(page).click()
  await expect(saved(page)).toBeVisible()
  expect(sent[1]).toEqual(sent[0])
  expect(await readOrder(page.request, orderId)).toMatchObject({ note: 'Zadzwonić', version: '2.0' })
})

test('NOTE-03 po zgubionej odpowiedzi ktoś zmienił notatkę: dokończenie nie udaje, że widać moją', async ({ page }) => {
  const orderId = await open(page)
  await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : pass(route)))
  await note(page).fill('Moja')
  await save(page).click()
  await expect(finish(page)).toBeVisible()
  await someoneNotes(page.request, orderId, 'Od Ani')
  await finish(page).click()
  await expect(page.getByText('Zapisano, ale potem ktoś zmienił notatkę.')).toBeVisible()
  await expect(note(page)).toHaveValue('Od Ani')
})

test('NOTE-04 dwa kliknięcia zapisują raz', async ({ page }) => {
  const orderId = await open(page)
  const sent = await onSave(page, pass)
  await note(page).fill('Zadzwonić')
  await clickTwice(page, 'Zapisz notatkę')
  await expect(saved(page)).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(await readOrder(page.request, orderId)).toMatchObject({ version: '2.0' })
})

test('NOTE-05 odmowa: tekst zostaje, a następny zapis się udaje i nie ma obok niego błędu', async ({ page }) => {
  await open(page)
  await onSave(page, (route, turn) => (turn === 1 ? refuse(403, 'FORBIDDEN')(route) : pass(route)))
  await note(page).fill('Zadzwonić')
  await save(page).click()
  await expect(alert(page)).toContainText('Nie zapisano. Nie masz prawa')
  await expect(note(page)).toHaveValue('Zadzwonić')
  await note(page).fill('Zadzwonić jutro')
  await expect(alert(page)).toHaveCount(0)
  await save(page).click()
  await expect(saved(page)).toBeVisible()
  await expect(alert(page)).toHaveCount(0)
})

test('NOTE-06 ktoś zmienił notatkę: moja zostaje, widzę jego i dopiero wtedy decyduję', async ({ page }) => {
  const orderId = await open(page)
  await note(page).fill('Moja')
  await someoneNotes(page.request, orderId, 'Od Ani')
  await save(page).click()
  await expect(alert(page)).toContainText('Ktoś zmienił notatkę na: „Od Ani”. Twoja nie jest zapisana.')
  await expect(note(page)).toHaveValue('Moja')
  expect(await readOrder(page.request, orderId)).toMatchObject({ note: 'Od Ani' })
  await expect(save(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Zastąp notatkę' }).click()
  await expect(saved(page)).toBeVisible()
  expect(await readOrder(page.request, orderId)).toMatchObject({ note: 'Moja' })
})

test('NOTE-07 odświeżenie w tle: pusty formularz bierze nowe dane, a wpisany tekst zostaje', async ({ page }) => {
  const orderId = await open(page)
  await someoneNotes(page.request, orderId, 'Od Ani')
  await comeBack(page)
  await expect(note(page)).toHaveValue('Od Ani')
  await note(page).fill('Moja')
  await someoneNotes(page.request, orderId, 'Od Marka')
  await comeBack(page)
  await expect(alert(page)).toContainText('Ktoś zmienił notatkę na: „Od Marka”.')
  await expect(note(page)).toHaveValue('Moja')
  await page.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await expect(note(page)).toHaveValue('Od Marka')
  await expect(alert(page)).toHaveCount(0)
})

test('NOTE-08 nieudane wczytanie da się ponowić, a nieudane odświeżenie nie zabiera danych', async ({ page }) => {
  const orderId = await newOrder(page.request)
  let isBroken = true
  await page.route(`**/api/orders/${orderId}`, (route) => (isBroken ? refuse(503, 'DOWN')(route) : pass(route)))
  await page.goto(`/orders/${orderId}`)
  await expect(alert(page)).toContainText('Nie udało się wczytać zamówienia.')
  isBroken = false
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await note(page).fill('Moja')
  isBroken = true
  await comeBack(page)
  await expect(alert(page)).toContainText('Nie udało się odświeżyć danych.')
  await expect(note(page)).toHaveValue('Moja')
})

test('NOTE-09 nieznane zamówienie nie udaje pustego, a usunięte w trakcie nie zabiera wpisanego tekstu', async ({ page }) => {
  await page.goto(`/orders/${randomUUID()}`)
  await expect(alert(page)).toContainText('Nie ma takiego zamówienia.')
  await open(page)
  await note(page).fill('Długi tekst,\nktórego szkoda')
  await page.route('**/api/orders/**', refuse(404, 'NOT_FOUND'))
  await save(page).click()
  await expect(alert(page)).toContainText('Nie ma takiego zamówienia.')
  await expect(page.getByLabel('Twoja niezapisana notatka')).toHaveValue('Długi tekst,\nktórego szkoda')
})

test('NOTE-10 za długiej notatki nie da się zapisać i widać, o ile ją skrócić', async ({ page }) => {
  await open(page)
  await note(page).fill('ą'.repeat(501))
  await expect(note(page)).toHaveAccessibleDescription('Skróć notatkę o 1 zn.')
  await expect(save(page)).toBeDisabled()
  await note(page).fill('ą'.repeat(500))
  await expect(save(page)).toBeEnabled()
})

test('NOTE-11 spóźniony odczyt sprzed zapisu nie cofa tego, co zapisano', async ({ page }) => {
  const orderId = await open(page)
  const [old, late] = [gate(), gate()]
  await page.route(`**/api/orders/${orderId}`, async (route) => {
    const response = await route.fetch({ maxRetries: 3 })
    old.open()
    await late.opened
    await route.fulfill({ response }).catch(() => undefined)
  }, { times: 1 })
  await comeBack(page)
  await old.opened
  await note(page).fill('Nowa')
  await save(page).click()
  await expect(saved(page)).toBeVisible()
  late.open()
  await page.waitForTimeout(300)
  await expect(note(page)).toHaveValue('Nowa')
  await expect(saved(page)).toBeVisible()
})

test('NOTE-12 serwer leży: człowiek może wyjść, a przed utratą tekstu ekran pyta', async ({ page }) => {
  await openFromCheckout(page)
  await note(page).fill('Zadzwonić')
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription('Notatka nie jest zapisana. Po wyjściu Twój tekst może przepaść.')
  await page.mouse.click(5, 5)
  await page.waitForTimeout(300)
  await page.getByRole('dialog').getByRole('button', { name: 'Zostań' }).click()
  await expect(note(page)).toHaveValue('Zadzwonić')
  await onSave(page, refuse(503, 'DOWN'))
  await save(page).click()
  await expect(finish(page)).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toContainText('Nie wiemy jeszcze, czy notatka się zapisze.')
  await page.getByRole('dialog').getByRole('button', { name: 'Wyjdź' }).click()
  await expect(page.getByRole('heading')).toHaveText('Zamówienie przyjęte')
})

test('NOTE-13 odmowę widać także wtedy, gdy ktoś wcześniej zmienił notatkę', async ({ page }) => {
  const orderId = await open(page)
  await note(page).fill('Moja')
  await someoneNotes(page.request, orderId, 'Od Ani')
  await comeBack(page)
  await onSave(page, refuse(401, 'UNAUTHORIZED'))
  await page.getByRole('button', { name: 'Zastąp notatkę' }).click()
  await expect(alert(page)).toContainText('Nie zapisano. Wygasło logowanie.')
})

test('NOTE-14 powrót w trakcie zapisu: ekran mówi, że zapisuje, i nie przyjmuje drugiego tekstu', async ({ page }) => {
  await openFromCheckout(page)
  const slow = gate()
  await onSave(page, async (route) => {
    await slow.opened
    await pass(route)
  })
  await note(page).fill('Pierwsza')
  await save(page).click()
  await page.goBack()
  await expect(page.getByRole('dialog')).toContainText('Nie wiemy jeszcze, czy notatka się zapisze.')
  await page.getByRole('dialog').getByRole('button', { name: 'Wyjdź' }).click()
  await expect(page.getByRole('heading')).toHaveText('Zamówienie przyjęte')
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
  await expect(page.getByText('Zapisuję notatkę…')).toBeVisible()
  await expect(note(page)).not.toBeEditable()
  slow.open()
  await expect(note(page)).toHaveValue('Pierwsza')
  await expect(note(page)).toBeEditable()
  await expect(alert(page)).toHaveCount(0)
})

test('NOTE-15 ktoś zapisał to samo: nie ma już czego zapisywać ani o co pytać przy wyjściu', async ({ page }) => {
  const orderId = await open(page)
  await note(page).fill('Pilne')
  await someoneNotes(page.request, orderId, 'Pilne')
  await comeBack(page)
  await expect(page.getByText('Masz niezapisane zmiany.')).toHaveCount(0)
  await expect(save(page)).toBeDisabled()
})

test('NOTE-16 zapis doszedł, a zamówienie ktoś usunął: ekran nie mówi, że nie zapisano', async ({ page }) => {
  const orderId = await open(page)
  await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : refuse(410, 'GONE')(route)))
  await note(page).fill('Ważna')
  await save(page).click()
  await expect(finish(page)).toBeVisible()
  await page.route(`**/api/orders/${orderId}`, refuse(503, 'DOWN'))
  await finish(page).click()
  await expect(page.getByText('Notatka się zapisała, ale ktoś usunął potem to zamówienie.')).toBeVisible()
  await expect(page.getByText('Nie zapisano')).toHaveCount(0)
})

test('NOTE-17 po zapisie nieudane odświeżenie zabiera „Zapisano”, a nie dokłada go do błędu', async ({ page }) => {
  const orderId = await open(page)
  await note(page).fill('Zadzwonić')
  await save(page).click()
  await expect(saved(page)).toBeVisible()
  await page.route(`**/api/orders/${orderId}`, refuse(503, 'DOWN'))
  await comeBack(page)
  await expect(alert(page)).toContainText('Nie udało się odświeżyć danych.')
  await expect(saved(page)).toHaveCount(0)
})

test('NOTE-18 zły adres mówi po ludzku, co się stało', async ({ page }) => {
  await page.goto('/orders/%20')
  await expect(alert(page)).toContainText('Nie ma takiego zamówienia.')
  await page.goto('/nie-ma-takiej-strony')
  await expect(page.getByRole('heading')).toHaveText('Nie ma takiej strony')
  await page.getByRole('link', { name: 'Przejdź na początek' }).click()
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
})

test('NOTE-19 zapis doszedł, a zamówienia już nie ma: ekran nie nazywa notatki niezapisaną i nie pyta przy wyjściu', async ({ page }) => {
  await openFromCheckout(page)
  await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : refuse(410, 'GONE')(route)))
  await note(page).fill('Ważna')
  await save(page).click()
  await expect(finish(page)).toBeVisible()
  await page.route('**/api/orders/*', refuse(404, 'NOT_FOUND'))
  await finish(page).click()
  await expect(alert(page)).toContainText('Notatka się zapisała, ale ktoś usunął potem to zamówienie.')
  await expect(page.getByLabel('Treść notatki')).toHaveValue('Ważna')
  await expect(page.getByText('niezapisana')).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(/checkout/)
})

test('NOTE-20 odmowa po wyjściu: po powrocie widać ją i tekst, aż człowiek zdecyduje', async ({ page }) => {
  await openFromCheckout(page)
  const slow = gate()
  await onSave(page, async (route) => {
    await slow.opened
    await refuse(403, 'FORBIDDEN')(route)
  })
  await note(page).fill('Pierwsza')
  await save(page).click()
  await leaveAndReturn(page)
  await expect(page.getByText('Zapisuję notatkę…')).toBeVisible()
  await expect(note(page)).toHaveValue('Pierwsza')
  slow.open()
  await expect(alert(page)).toContainText('Nie zapisano. Nie masz prawa')
  await expect(note(page)).toHaveValue('Pierwsza')
  await page.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await expect(note(page)).toHaveValue('')
  await expect(alert(page)).toHaveCount(0)
})

test('NOTE-21 wyjście, gdy nie wiadomo: po powrocie ekran nadal to mówi i kończy ten sam zapis', async ({ page }) => {
  await openFromCheckout(page)
  const sent = await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : pass(route)))
  await note(page).fill('Pierwsza')
  await save(page).click()
  await expect(finish(page)).toBeVisible()
  await leaveAndReturn(page)
  await expect(alert(page)).toContainText('Nie wiemy, czy notatka się zapisała.')
  await expect(note(page)).toHaveValue('Pierwsza')
  await finish(page).click()
  await expect(saved(page)).toBeVisible()
  expect(sent[1]).toEqual(sent[0])
  await note(page).fill('Druga')
  await save(page).click()
  await expect(saved(page)).toBeVisible()
  expect(sent).toHaveLength(3)
  expect(sent[2]).toMatchObject({ version: '"2.0"', body: { note: 'Druga' } })
  expect(sent[2]?.['id']).not.toBe(sent[0]?.['id'])
})
