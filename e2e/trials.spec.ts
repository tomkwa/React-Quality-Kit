import type { Page } from '@playwright/test'
import { accidents, change, drafts, loseAnswer, onSave } from './accidents.ts'
import { checkScreen, expect, test } from './test.ts'
import type { ScreenName } from './trials/main.tsx'

const open = (screen: ScreenName, document: string) => () => Promise.resolve({ screen: `/e2e/trials/?screen=${screen}`, document: `/trials/${document}/1` })
const count = (page: Page, name: string) => page.getByLabel(name)

accidents('zwrot', {
  open: open('refund', 'orders'),
  fill: (page) => count(page, 'Kubek').fill('2'),
  submit: 'Zapisz zwrot',
  saved: { items: [{ id: 'cup', left: 1 }, { id: 'coffee' }] },
  someoneElse: { method: 'POST', path: '/refunds', data: { coffee: 1 } },
})

accidents('wysyłka jednym kliknięciem', {
  open: open('shipping', 'shipments'),
  submit: 'Oznacz jako wysłane',
  saved: { isShipped: true },
  someoneElse: { method: 'PUT', path: '/place', data: { place: 'Sklep' } },
})

accidents('część ekranu z jednym polem', {
  open: open('parcel', 'parcels'),
  part: 'Notatka do paczki',
  fill: (page) => page.getByLabel('Notatka', { exact: true }).fill('Kruche'),
  submit: 'Zapisz notatkę',
  saved: { note: 'Kruche', name: 'Ania' },
  someoneElse: { method: 'PUT', path: '/note', data: { note: 'Pilne' } },
})

accidents('część ekranu z kilkoma polami', {
  open: open('parcel', 'parcels'),
  part: 'Adres',
  fill: (page) => page.getByLabel('Odbiorca').fill('Ania B.'),
  submit: 'Zapisz adres',
  saved: { name: 'Ania B.', note: '' },
  someoneElse: { method: 'PUT', path: '/address', data: { name: 'Anna', city: 'Gdynia' } },
})

const sent = { row: 'Paczka 1', submit: 'Oznacz jako wysłane', saved: { isSent: true }, someoneElse: { method: 'PUT', path: '/sent', data: { isSent: true } } }
accidents('przycisk w wierszu listy', { open: open('parcels', 'parcels'), ...sent })
accidents('przycisk jako część ekranu', { open: open('parcel', 'parcels'), ...sent })

const isVisible = (page: Page) => page.getByRole('switch', { name: 'Widoczny w sklepie' })
const size = (page: Page, name: string) => page.getByRole('group', { name: 'Rozmiary' }).getByRole('checkbox', { name })

accidents('produkt', {
  open: open('product', 'products'),
  fill: async (page) => {
    await page.getByLabel('Kategoria').selectOption('Kawa')
    await isVisible(page).uncheck()
    await size(page, 'S').uncheck()
  },
  submit: 'Zapisz produkt',
  saved: { category: 'coffee', isVisible: false, sizes: ['M'] },
})

test('zwrot liczy kwotę na bieżąco, a odmowa po cudzym zwrocie mówi, dlaczego', async ({ page }) => {
  await page.goto('/e2e/trials/?screen=refund')
  const save = page.getByRole('button', { name: 'Zapisz zwrot' })
  await expect(save).toBeDisabled()
  await count(page, 'Kubek').fill('2')
  await count(page, 'Kawa').fill('1')
  await expect(page.getByLabel('Kwota zwrotu')).toHaveText('142,00 zł')
  await expect(page.getByText('142,00 zł · niezapisane')).toBeVisible()
  await onSave(page, async (route, turn) => {
    if (turn > 1) return route.continue()
    await change(page.request, '/trials/orders/1', { method: 'POST', path: '/refunds', data: { cup: 2 } })
    await route.fulfill({ status: 409, json: { error: 'TOO_MANY' } })
  })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Tylu sztuk już nie ma do zwrotu.')
  await expect(count(page, 'Kubek')).toHaveAccessibleDescription(/Zostało 1 szt\./)
  await count(page, 'Kubek').fill('1')
  await save.click()
  await expect(page.getByText(/^Zapisano zwrot/)).toBeVisible()
  await expect(count(page, 'Kubek')).toHaveValue('')
  await expect(count(page, 'Kubek')).toHaveAccessibleDescription(/Zostało 0 szt\./)
})

test('czynność bez pól: wykonana, cofnięta i wykonana znowu, a drugi klik podwójnego kliknięcia nic nie cofa', async ({ page }) => {
  await page.goto('/e2e/trials/?screen=shipping')
  const sent = await onSave(page, (route) => route.continue())
  const ship = page.getByRole('button', { name: 'Oznacz jako wysłane' })
  const undo = page.getByRole('button', { name: 'Cofnij wysyłkę' })
  await ship.click()
  await expect(page.getByText('Paczka wysłana · Magazyn · Wysłane razem: 1')).toBeVisible()
  await expect(page.getByText(/^Zapisano status wysyłki/)).toBeVisible()
  await expect(undo).toBeEnabled()
  await page.mouse.down({ clickCount: 2 })
  await page.mouse.up({ clickCount: 2 })
  await undo.click()
  await expect(page.getByText('Paczka czeka · Magazyn · Wysłane razem: 0')).toBeVisible()
  await ship.click()
  await expect(page.getByText('Paczka wysłana')).toBeVisible()
  await expect(undo).toBeEnabled()
  expect(sent.map(({ body }) => body)).toEqual([{ isShipped: true }, { isShipped: false }, { isShipped: true }])
})

test('czynność bez pól po zgubionej odpowiedzi kończy to, co zaczęła, choć dokument już się zmienił', async ({ page }) => {
  await page.goto('/e2e/trials/?screen=shipping')
  const sent = await onSave(page, (route, turn) => (turn > 1 ? route.continue() : loseAnswer(route)))
  await page.getByRole('button', { name: 'Oznacz jako wysłane' }).click()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy')
  await page.reload()
  await expect(page.getByText('Paczka wysłana')).toBeVisible()
  await page.getByRole('button', { name: 'Sprawdź i dokończ' }).click()
  await expect(page.getByText(/^Zapisano status wysyłki .*Tylko raz\.$/)).toBeVisible()
  expect(sent[1]).toEqual(sent[0])
  await expect(page.getByText('Paczka wysłana')).toBeVisible()
  expect(await drafts(page)).toEqual([])
})

test('przełącznik i lista zaznaczeń: człowiek czyta słowa, nie zapis techniczny', async ({ page }) => {
  await page.goto('/e2e/trials/?screen=product')
  const alert = page.getByRole('alert')
  const dialog = page.getByRole('dialog')
  const ania = (data: object) => change(page.request, '/trials/products/1', { method: 'PUT', path: '', data: { ...data } })
  await page.getByLabel('Kategoria').selectOption('Kawa')
  await ania({ category: 'mug', isVisible: false, sizes: ['S', 'L'] })
  await page.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(alert).toContainText('Widoczny w sklepie: Tak → Nie, Rozmiary: S, M → S, L.')
  await expect(isVisible(page)).toHaveAccessibleDescription('Zmienił ktoś inny: Tak → Nie')
  await checkScreen(page)
  await page.getByRole('button', { name: 'Zapisz moją zmianę' }).click()
  await expect(page.getByText(/^Zapisano produkt/)).toBeVisible()
  await size(page, 'S').uncheck()
  await size(page, 'L').uncheck()
  await isVisible(page).check()
  await ania({ category: 'mug', isVisible: false, sizes: ['M'] })
  await page.getByRole('button', { name: 'Zapisz produkt' }).click()
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*żaden/ })).toBeChecked()
  await expect(dialog).toContainText('Wcześniej było: S, L')
  await checkScreen(page)
})
