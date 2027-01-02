import type { Page } from '@playwright/test'
import { countReads, loseAnswer, onSave, pass, refuse } from './network.ts'
import { newOrder, readOrder, someoneNotes } from './orders.ts'
import { expect, test } from './test.ts'

const language = (page: Page) => page.getByRole('combobox', { name: /^(Język|Language)$/ })
const speak = (page: Page, name: string) => language(page).selectOption({ label: name })
const shown = (page: Page) => page.locator('html')
const polish = /[ąćęłńóśźż]/i

test.describe('przeglądarka po angielsku', () => {
  test.use({ locale: 'en-US' })

  test('LANG-01 pierwsze wejście pokazuje cały zakup, listę i zamówienie po angielsku, z kwotami po angielsku', async ({ page }) => {
    await page.goto('/')
    await expect(shown(page)).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { name: 'New order' })).toBeVisible()
    await page.getByLabel('Price (PLN)').fill('abc')
    await expect(page.getByLabel('Price (PLN)')).toHaveAccessibleDescription('Enter an amount, for example 45.50.')
    await page.getByLabel('Price (PLN)').fill('1234.50')
    await expect(page.getByLabel('To pay')).toHaveText(/^PLN\s1,234\.50$/)
    await expect(page.locator('body')).not.toContainText(polish)
    await page.getByRole('button', { name: 'Order' }).click()
    await expect(page.getByText('Order placed.')).toHaveText(/^Order placed\. Invoice for PLN\s1,234\.50\.$/)
    await page.getByRole('link', { name: 'See the order' }).click()
    await page.getByRole('textbox', { name: 'Note', exact: true }).fill('x'.repeat(502))
    await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toHaveAccessibleDescription('Shorten the note by 2 characters.')
    await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Call before delivery')
    await page.getByRole('button', { name: 'Save the note' }).click()
    await expect(page.getByText('The note is saved.')).toBeVisible()
    await expect(page.locator('main')).not.toContainText(polish)
    await page.getByRole('link', { name: 'Back to the list' }).click()
    await page.getByLabel('Search').fill('Call before')
    const found = page.getByRole('row').filter({ has: page.getByRole('link') })
    await expect(found).toHaveCount(1)
    await expect(found).toContainText(/PLN\s1,234\.50/)
    await expect(found).toContainText('Issued')
  })

  test('LANG-02 brak strony i nieudane wczytanie też mówią po angielsku', async ({ page }) => {
    await page.route(/\/api\/orders(\?|$)/, refuse(503, 'DOWN'))
    await page.goto('/nowhere')
    await expect(page.getByRole('heading', { name: 'There is no such page' })).toBeVisible()
    await page.getByRole('link', { name: 'Orders', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('The orders could not be loaded.')
    await expect(page.getByRole('button', { name: 'Load again' })).toBeVisible()
  })
})

test('LANG-11 karta zamówienia, anulowanie i historia mówią po angielsku, a wpisany powód przeżywa zmianę języka', async ({ page }) => {
  await page.goto('/orders/ZAM-0993')
  await page.getByRole('button', { name: 'Anuluj zamówienie…' }).click()
  await page.getByRole('dialog').getByLabel('Powód anulowania').fill('Bought twice')
  await page.keyboard.press('Escape')
  await speak(page, 'English')
  await expect(page.getByText('A reason is typed in, but the order is not cancelled.')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel the order…' }).click()
  await expect(page.getByRole('dialog')).not.toContainText(polish)
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel the order' }).click()
  await expect(page.getByText('Reason: Bought twice')).toBeVisible()
  await page.getByRole('tab', { name: 'History of changes' }).click()
  await expect(page.getByRole('row').nth(1)).toContainText('Order cancelled')
  await expect(page.locator('main')).not.toContainText(polish)
  await page.goto('/orders?q=nowhere')
  await expect(page.getByText('No matching orders.')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(polish)
})

test.describe('przeglądarka w języku, którego aplikacja nie zna', () => {
  test.use({ locale: 'de-DE' })

  test('LANG-03 nieznany język i bzdura w pamięci dają pierwszy język aplikacji', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('language', 'toString'))
    await page.goto('/orders')
    await expect(shown(page)).toHaveAttribute('lang', 'pl')
    await expect(page.getByRole('heading', { name: 'Zamówienia' })).toBeVisible()
  })
})

test('LANG-04 zmiana języka w trakcie pisania zostawia tekst, niczego nie czyta od nowa i nie pyta o wyjście', async ({ page }) => {
  const orderId = await newOrder(page.request)
  await page.goto(`/orders/${orderId}`)
  await page.getByRole('textbox', { name: 'Notatka', exact: true }).fill('Zadzwonić przed 12')
  await expect(page.getByText('Masz niezapisane zmiany.')).toBeVisible()
  const reads = countReads(page, /^\/api\//)
  await language(page).focus()
  await speak(page, 'English')
  await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue('Zadzwonić przed 12')
  await expect(page.getByText('You have unsaved changes.')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(language(page)).toBeFocused()
  expect(reads).toEqual([])
  await page.getByRole('button', { name: 'Save the note' }).click()
  await expect(page.getByText('The note is saved.')).toBeVisible()
  expect(await readOrder(page.request, orderId)).toMatchObject({ note: 'Zadzwonić przed 12' })
})

test('LANG-05 cena wpisana z przecinkiem znaczy to samo w obu językach', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('45,50')
  await expect(page.getByLabel('Do zapłaty')).toHaveText(/^45,50\szł$/)
  await speak(page, 'English')
  await expect(page.getByLabel('Price (PLN)')).toHaveValue('45,50')
  await expect(page.getByLabel('To pay')).toHaveText(/^PLN\s45\.50$/)
  await page.getByLabel('Price (PLN)').fill('1,234')
  await expect(page.getByLabel('Price (PLN)')).toHaveAccessibleDescription('Enter an amount, for example 45.50.')
  await expect(page.getByRole('button', { name: 'Order', exact: true })).toBeDisabled()
})

test('LANG-06 wybór pamięta się po odświeżeniu i od razu przechodzi do drugiej karty', async ({ page, context }) => {
  await page.goto('/orders')
  const other = await context.newPage()
  await other.goto('/orders')
  await expect(other.getByRole('heading', { name: 'Zamówienia' })).toBeVisible()
  await speak(page, 'English')
  await expect(other.getByRole('heading', { name: 'Orders' })).toBeVisible()
  await expect(shown(other)).toHaveAttribute('lang', 'en')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible()
  await expect(language(page)).toHaveValue('en')
  await speak(page, 'Polski')
  await expect(other.getByRole('heading', { name: 'Zamówienia' })).toBeVisible()
  await speak(page, 'English')
  await expect(other.getByRole('heading', { name: 'Orders' })).toBeVisible()
  await other.evaluate(() => localStorage.clear())
  await expect(page.getByRole('heading', { name: 'Zamówienia' })).toBeVisible()
})

test('LANG-07 bez pamięci przeglądarki język i tak się zmienia', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/orders')
  await expect(page.getByRole('heading', { name: 'Zamówienia' })).toBeVisible()
  await speak(page, 'English')
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible()
  await page.getByRole('link', { name: 'New order' }).click()
  await expect(page.getByLabel('Price (PLN)')).toBeVisible()
})

test('LANG-08 zmiana języka, gdy nie wiadomo, czy się zapisało: ostrzeżenie zostaje, a powtórka ma ten sam numer', async ({ page }) => {
  const orderId = await newOrder(page.request)
  await page.goto(`/orders/${orderId}`)
  const sent = await onSave(page, (route, turn) => (turn === 1 ? loseAnswer(route) : pass(route)))
  await page.getByRole('textbox', { name: 'Notatka', exact: true }).fill('Oddzwonić')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy, czy notatka się zapisała.')
  await speak(page, 'English')
  await expect(page.getByRole('alert')).toContainText('We do not know whether the note was saved.')
  await page.getByRole('button', { name: 'Check and finish' }).click()
  await expect(page.getByText('The note is saved.')).toBeVisible()
  expect(sent).toHaveLength(2)
  expect(sent[1]).toEqual(sent[0])
})

test('LANG-09 odmowa i cudza zmiana, które już widać, zmieniają język razem z ekranem, a cudzy tekst zostaje', async ({ page }) => {
  const orderId = await newOrder(page.request)
  await page.goto(`/orders/${orderId}`)
  await page.getByRole('textbox', { name: 'Notatka', exact: true }).fill('moja')
  await someoneNotes(page.request, orderId, 'żółta teczka')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByRole('alert')).toContainText('Ktoś zmienił notatkę na: „żółta teczka”.')
  await speak(page, 'English')
  await expect(page.getByRole('alert')).toContainText('Somebody changed the note to: “żółta teczka”.')
  await expect(page.getByRole('button', { name: 'Replace the note' })).toBeVisible()
})

test('LANG-10 zmiana języka na przewiniętej liście zostawia filtr, miejsce i wiersze', async ({ page }) => {
  await page.goto('/orders?invoice=issued')
  const list = page.locator('[data-scroll-restoration-id]')
  await expect(page.getByRole('row').nth(1)).toBeVisible()
  await list.evaluate((frame) => frame.scrollTo({ top: 1120 }))
  await expect(page.locator('tr[aria-rowindex="22"]')).toBeInViewport()
  await expect(page.locator('tr[aria-rowindex="2"]')).toHaveCount(0)
  const inView = () =>
    list.evaluate((frame) => {
      const { top, bottom } = frame.getBoundingClientRect()
      const isSeen = (row: Element) => row.getBoundingClientRect().bottom > top && row.getBoundingClientRect().top < bottom
      return [...frame.querySelectorAll('tbody tr')].filter(isSeen).map((row) => row.querySelector('a')?.textContent)
    })
  const before = await inView()
  expect(before.length).toBeGreaterThan(5)
  await speak(page, 'English')
  await expect(page.getByLabel('Invoice')).toHaveValue('issued')
  await expect(page).toHaveURL('/orders?invoice=issued')
  expect(await list.evaluate((frame) => frame.scrollTop)).toBe(1120)
  expect(await inView()).toEqual(before)
})
