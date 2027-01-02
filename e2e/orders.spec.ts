import type { Page } from '@playwright/test'
import { comeBack, countReads, gate, holdReads, refuse } from './network.ts'
import { breakReads, newOrder, someoneNotes } from './orders.ts'
import { expect, test } from './test.ts'

const lists = /\/api\/orders(\?|$)/
const details = /\/api\/orders\/ZAM-/
const search = (page: Page) => page.getByLabel('Szukaj')
const row = (page: Page, orderId: string) => page.getByRole('link', { name: new RegExp(`^${orderId}`) })
const rows = (page: Page) => page.getByRole('table', { name: 'Zamówienia' }).getByRole('link')
const line = (page: Page, orderId: string) => page.getByRole('row').filter({ has: row(page, orderId) })
const note = (page: Page) => page.getByRole('textbox', { name: 'Notatka', exact: true })
const back = (page: Page) => page.getByRole('link', { name: 'Wróć do listy' })
const rowHeight = (page: Page) => page.getByRole('row').filter({ has: page.getByRole('link') }).first().evaluate((row) => row.getBoundingClientRect().height)
const place = (page: Page) => page.locator('[data-scroll-restoration-id]').evaluate((list) => list.scrollTop)
const scrollTo = (page: Page, top: number) => page.locator('[data-scroll-restoration-id]').evaluate((list, y) => list.scrollTo(0, y), top)

async function open(page: Page, address = '/orders') {
  await page.goto(address)
  await expect(rows(page).first()).toBeVisible()
}

test('LIST-01 lista pokazuje najnowsze, a filtr zostaje w adresie także po odświeżeniu strony', async ({ page }) => {
  await open(page)
  await expect(rows(page).first()).toContainText('ZAM-1000')
  await search(page).fill('zam-000')
  await page.getByLabel('Faktura').selectOption('Wymaga pomocy')
  await expect(rows(page)).toHaveText([/^ZAM-0005/])
  await expect(page).toHaveURL('/orders?q=zam-000&invoice=stuck')
  await page.reload()
  await expect(search(page)).toHaveValue('zam-000')
  await expect(rows(page)).toHaveText([/^ZAM-0005/])
})

test('LIST-02 spóźniona odpowiedź na krótsze słowo nie zastępuje nowszej', async ({ page }) => {
  await open(page)
  const late = gate()
  await page.route(/q=zam-09(&|$)/, async (route) => {
    await late.opened
    await route.continue().catch(() => {})
  })
  await search(page).fill('zam-09')
  await search(page).fill('zam-0987')
  await expect(rows(page)).toHaveText([/^ZAM-0987/])
  late.open()
  await page.waitForTimeout(300)
  await expect(rows(page)).toHaveText([/^ZAM-0987/])
})

test('LIST-03 w trakcie szukania widać poprzednią listę i napis, że szukam', async ({ page }) => {
  await open(page)
  const top = async () => (await rows(page).first().boundingBox())?.y
  const before = await top()
  const answer = await holdReads(page, lists)
  await search(page).fill('0987')
  await expect(page.getByText('Szukam…')).toBeVisible()
  await expect(rows(page).first()).toContainText('ZAM-1000')
  expect(await top()).toBe(before)
  answer()
  await expect(rows(page)).toHaveText([/^ZAM-0987/])
  await expect(page.getByText('Szukam…')).toHaveCount(0)
})

test('LIST-04 tysiąc zamówień: następna strona przychodzi przed końcem, a na ekranie jest tylko kilkadziesiąt wierszy', async ({ page }) => {
  const reads = countReads(page, lists)
  await open(page)
  await page.waitForTimeout(300)
  expect(reads).toHaveLength(1)
  await scrollTo(page, (await rowHeight(page)) * 20)
  await expect(row(page, 'ZAM-0975')).toBeVisible()
  await expect.poll(() => reads.length).toBe(2)
  for (let index = 0; index < 1000; index += 40) {
    await expect(async () => {
      await scrollTo(page, (await rowHeight(page)) * index)
      await expect(row(page, `ZAM-${String(1000 - index).padStart(4, '0')}`)).toBeInViewport({ timeout: 100 })
    }).toPass()
    expect(await rows(page).count()).toBeLessThan(60)
  }
  await scrollTo(page, (await rowHeight(page)) * 1000)
  await expect(row(page, 'ZAM-0001')).toBeInViewport()
  expect(new Set(reads).size).toBe(reads.length)
})

test('LIST-05 nieudana dalsza strona nie zabiera listy i da się ją wczytać ponownie', async ({ page }) => {
  let isBroken = true
  await page.route(/after=/, (route) => (isBroken ? refuse(503, 'DOWN')(route) : route.continue()))
  await open(page)
  await scrollTo(page, (await rowHeight(page)) * 40)
  await expect(page.getByRole('alert')).toContainText('Nie udało się wczytać dalszych zamówień.')
  await expect(row(page, 'ZAM-0955')).toBeVisible()
  isBroken = false
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await scrollTo(page, (await rowHeight(page)) * 60)
  await expect(row(page, 'ZAM-0938')).toBeVisible()
})

test('LIST-06 nieudane wczytanie da się ponowić, a nieudane odświeżenie nie zabiera listy', async ({ page }) => {
  await page.clock.install()
  let isBroken = true
  await page.route(lists, (route) => (isBroken ? refuse(503, 'DOWN')(route) : route.continue()))
  await page.goto('/orders')
  await expect(page.getByRole('alert')).toContainText('Nie udało się wczytać zamówień.')
  isBroken = false
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(rows(page).first()).toBeVisible()
  isBroken = true
  await page.clock.fastForward('00:31')
  await comeBack(page)
  await expect(page.getByRole('alert')).toContainText('Nie udało się odświeżyć listy. Widzisz poprzednią.')
  await expect(rows(page).first()).toBeVisible()
})

test('LIST-07 bzdury w adresie dają zwykłą listę, a brak wyników mówi to wprost', async ({ page }) => {
  await open(page, '/orders?invoice=toString&page=-1&q=%20')
  await expect(rows(page).first()).toContainText('ZAM-1000')
  await search(page).fill('nie ma takiego')
  await expect(page.getByText('Nie ma takich zamówień.')).toBeVisible()
  await expect(rows(page)).toHaveCount(0)
})

test('LIST-08 powrót: ten sam filtr, to samo miejsce i zaznaczony wiersz, zanim serwer odpowie', async ({ page }) => {
  await open(page, '/orders?q=zam')
  await scrollTo(page, (await rowHeight(page)) * 30)
  const from = await place(page)
  await row(page, 'ZAM-0968').click()
  await expect(note(page)).toBeVisible()
  await holdReads(page, '**/api/**')
  await back(page).click()
  await expect(row(page, 'ZAM-0968')).toBeFocused()
  await expect(search(page)).toHaveValue('zam')
  expect(await place(page)).toBe(from)
  await page.goForward()
  await page.goBack()
  await expect(row(page, 'ZAM-0968')).toBeInViewport()
  expect(await place(page)).toBe(from)
})

test('LIST-09 nowy filtr zaczyna od góry listy', async ({ page }) => {
  await open(page)
  await scrollTo(page, (await rowHeight(page)) * 30)
  await search(page).fill('zam-0')
  await expect(row(page, 'ZAM-0999')).toBeInViewport()
  await page.waitForTimeout(300)
  expect(await place(page)).toBe(0)
})

test('LIST-10 sama klawiatura: strzałki chodzą po liście, Enter otwiera, Esc wraca w to samo miejsce', async ({ page }) => {
  await open(page)
  await search(page).focus()
  for (let number = 1000; number > 970; number--) {
    await page.keyboard.press('ArrowDown')
    await expect(row(page, `ZAM-${String(number).padStart(4, '0')}`)).toBeFocused()
  }
  await expect(row(page, 'ZAM-0971')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(note(page)).toBeVisible()
  await expect(page).toHaveURL('/orders/ZAM-0972')
  await page.keyboard.press('Escape')
  await expect(row(page, 'ZAM-0972')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-0971')).toBeFocused()
})

test('LIST-11 Esc z niezapisanym tekstem pyta, a drugi Esc zamyka tylko pytanie', async ({ page }) => {
  await open(page)
  await rows(page).first().click()
  await note(page).fill('Ważne')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(note(page)).toHaveValue('Ważne')
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').getByRole('button', { name: 'Wyjdź' }).click()
  await expect(rows(page).first()).toBeVisible()
})

test('LIST-12 zapisana notatka jest na liście od razu po powrocie, zanim serwer odpowie', async ({ page }) => {
  await open(page)
  await row(page, 'ZAM-0999').click()
  await note(page).fill('Oddzwonić w piątek')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByText('Zapisano notatkę.')).toBeVisible()
  await holdReads(page, lists)
  await back(page).click()
  await expect(line(page, 'ZAM-0999')).toContainText('Oddzwonić w piątek')
})

test('LIST-13 nowe zamówienie jest na liście, choć lista była już w pamięci', async ({ page }) => {
  await open(page)
  await page.getByRole('link', { name: 'Nowe zamówienie' }).click()
  await page.getByLabel('Cena (zł)').fill('123,45')
  await page.getByRole('button', { name: 'Zamów' }).click()
  await expect(page.getByText('Zamówienie przyjęte.')).toBeVisible()
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await expect(page.getByRole('row').filter({ has: page.getByRole('link') }).first()).toContainText('123,45')
})

test('LIST-14 menu z listy zostawia filtr, który widać w polu', async ({ page }) => {
  await open(page, '/orders?q=0987')
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await page.waitForTimeout(200)
  await expect(search(page)).toHaveValue('0987')
  await expect(rows(page)).toHaveText([/^ZAM-0987/])
})

test('LIST-15 powrót prowadzi na tę samą listę, także po „Wstecz” z innego ekranu', async ({ page }) => {
  await open(page, '/orders?q=zam')
  await scrollTo(page, (await rowHeight(page)) * 30)
  const from = await place(page)
  await row(page, 'ZAM-0968').click()
  await expect(note(page)).toBeVisible()
  await page.getByRole('link', { name: 'Nowe zamówienie' }).click()
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
  await page.goBack()
  await expect(note(page)).toBeVisible()
  const reads = countReads(page, lists)
  await back(page).focus()
  await page.waitForTimeout(200)
  expect(reads).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/orders?q=zam')
  await expect(row(page, 'ZAM-0968')).toBeInViewport()
  expect(await place(page)).toBe(from)
})

test('LIST-16 zamówienie otwarte spoza listy też wraca na listę, a nie na poprzedni ekran', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('100')
  await page.getByRole('button', { name: 'Zamów' }).click()
  await page.getByRole('link', { name: 'Zobacz zamówienie' }).click()
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await expect(rows(page).first()).toBeVisible()
  await page.goBack()
  await back(page).click()
  await expect(page).toHaveURL('/orders')
  await expect(rows(page).first()).toBeVisible()
})

test('LIST-17 „Zapisano” nie czeka na odświeżenie listy', async ({ page }) => {
  await open(page)
  await row(page, 'ZAM-0999').click()
  await holdReads(page, lists)
  await note(page).fill('Oddzwonić')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByText('Zapisano notatkę.')).toBeVisible()
})

test('LIST-18 lista czytana przed zapisem, a dostarczona po nim, nie cofa zmiany', async ({ page }) => {
  const late = gate()
  let isRead = false
  await page.route(lists, async (route) => {
    const old = await route.fetch()
    isRead = true
    await late.opened
    await route.fulfill({ response: old }).catch(() => {})
  })
  await page.goto('/orders/ZAM-0999')
  await expect.poll(() => isRead).toBe(true)
  await note(page).fill('Oddzwonić')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).click()
  await expect(page.getByText('Zapisano notatkę.')).toBeVisible()
  late.open()
  await page.waitForTimeout(300)
  await page.unroute(lists)
  await back(page).click()
  await expect(line(page, 'ZAM-0999')).toContainText('Oddzwonić')
})

test('LIST-19 klawiatura działa na tym, co widać: Tab, strzałka po przewinięciu i wybór faktury', async ({ page, isMobile }) => {
  test.skip(isMobile, 'klawiatura jest przy komputerze')
  await open(page)
  await row(page, 'ZAM-0998').click()
  await expect(note(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(row(page, 'ZAM-0998')).toBeFocused()
  await expect(async () => {
    await scrollTo(page, (await rowHeight(page)) * 34)
    await expect(row(page, 'ZAM-0966')).toBeInViewport({ timeout: 200 })
  }).toPass()
  await expect(row(page, 'ZAM-0998')).toHaveCount(0)
  await scrollTo(page, (await rowHeight(page)) * 10)
  await expect(row(page, 'ZAM-0990')).toBeInViewport()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-0990')).toBeFocused()
  expect(await place(page)).toBe((await rowHeight(page)) * 10)
  await scrollTo(page, (await rowHeight(page)) * 30)
  await expect(row(page, 'ZAM-0970')).toBeInViewport()
  await page.getByLabel('Faktura').focus()
  await page.keyboard.press('Tab')
  await expect(row(page, 'ZAM-0970')).toBeFocused()
  expect(await place(page)).toBe((await rowHeight(page)) * 30)
  const isTaken = await page.getByLabel('Faktura').evaluate((select) => !select.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })))
  expect(isTaken).toBe(false)
})

test('LIST-20 wąskie okno: wiersz mieści się bez przewijania w bok', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 900 })
  await open(page)
  const list = page.locator('[data-scroll-restoration-id]')
  expect(await list.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
})

test('LIST-21 dwa szybkie kliknięcia w „Wróć do listy” cofają o jeden ekran', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await rows(page).first().click()
  await expect(note(page)).toBeVisible()
  await back(page).dblclick()
  await expect(rows(page).first()).toBeVisible()
  await page.waitForTimeout(300)
  await expect(page).toHaveURL('/orders')
})

test('LIST-22 powrót po odświeżeniu strony zamówienia zaznacza wiersz, także gdy lista wczytuje się od nowa', async ({ page }) => {
  await open(page)
  await row(page, 'ZAM-0997').click()
  await expect(note(page)).toBeVisible()
  const answer = await holdReads(page, lists)
  await page.reload()
  await expect(note(page)).toBeVisible()
  await back(page).click()
  await expect(page.getByRole('heading', { name: 'Zamówienia' })).toBeVisible()
  await page.waitForTimeout(300)
  answer()
  await expect(row(page, 'ZAM-0997')).toBeFocused()
})

test('LIST-23 przytrzymany Esc cofa o jeden ekran', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await rows(page).first().click()
  await expect(note(page)).toBeVisible()
  await page.evaluate(() => {
    for (const repeat of [false, true, true]) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat }))
  })
  await expect(rows(page).first()).toBeVisible()
  await page.waitForTimeout(300)
  await expect(page).toHaveURL('/orders')
})

test('LIST-24 po kliknięciu w menu pierwsza strzałka w dół wchodzi na listę, a z innych miejsc ekranu jej nie zabiera', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
  const menu = page.getByRole('link', { name: 'Zamówienia', exact: true })
  await (isMobile ? menu.tap() : menu.click())
  await expect(rows(page).first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-1000')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-0999')).toBeFocused()
  const other = page.getByRole('link', { name: 'Nowe zamówienie' })
  await other.focus()
  await page.keyboard.press('ArrowDown')
  await expect(other).toBeFocused()
})

test('LIST-25 menu z otwartego zamówienia zaczyna listę od góry, a nie od ostatnio otwartego wiersza', async ({ page }) => {
  await open(page)
  await row(page, 'ZAM-0998').click()
  await expect(note(page)).toBeVisible()
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await expect(rows(page).first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-1000')).toBeFocused()
})

test('LIST-26 Esc wraca na listę zaraz po zapisaniu, choć fokus stoi na wyszarzonym przycisku', async ({ page }) => {
  await open(page)
  await row(page, 'ZAM-0998').click()
  await note(page).fill('Oddzwonić')
  await page.getByRole('button', { name: 'Zapisz notatkę' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Zapisano notatkę.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zapisz notatkę' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Zapisz notatkę' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(row(page, 'ZAM-0998')).toBeFocused()
  await expect(line(page, 'ZAM-0998')).toContainText('Oddzwonić')
})

test('LIST-27 ramkę fokusu w menu widać przy klawiaturze, a nie po kliknięciu ani dotknięciu', async ({ page, isMobile }) => {
  await open(page)
  const menu = page.getByRole('link', { name: 'Zamówienia', exact: true })
  const hasRing = () => menu.evaluate((link) => link.matches(':focus-visible'))
  await (isMobile ? menu.tap() : menu.click())
  await expect(menu).toBeFocused()
  expect(await hasRing()).toBe(false)
  await page.keyboard.press('ArrowDown')
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(menu).toBeFocused()
  expect(await hasRing()).toBe(true)
})

test('LIST-28 menu na przewiniętej liście wraca na górę i zostawia filtr', async ({ page }) => {
  await open(page, '/orders?q=zam')
  await scrollTo(page, (await rowHeight(page)) * 30)
  await expect(row(page, 'ZAM-0970')).toBeInViewport()
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await expect(row(page, 'ZAM-1000')).toBeInViewport()
  expect(await place(page)).toBe(0)
  await expect(search(page)).toHaveValue('zam')
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-1000')).toBeFocused()
})

test('LIST-29 tabela: nagłówki i suma zostają przy przewijaniu, kwoty stoją równo, a wiersz ma swoją liczbę', async ({ page }) => {
  await open(page)
  const table = page.getByRole('table', { name: 'Zamówienia' })
  await expect(table.getByRole('columnheader').nth(1)).toHaveText('Kwota')
  await expect(line(page, 'ZAM-0999').getByRole('rowheader')).toContainText('ZAM-0999')
  await expect(line(page, 'ZAM-0999').getByRole('cell').first()).toHaveText(/^781,62\szł$/)
  await expect(line(page, 'ZAM-0999')).toHaveAttribute('aria-rowindex', '3')
  const amounts = [table.getByRole('columnheader').nth(1), line(page, 'ZAM-0999').getByRole('cell').first(), table.getByRole('row').last().getByRole('cell').first()]
  const ends = await Promise.all(amounts.map((cell) => cell.evaluate((element) => Math.round(element.getBoundingClientRect().right))))
  expect(new Set(ends).size).toBe(1)
  await scrollTo(page, (await rowHeight(page)) * 30)
  await expect(row(page, 'ZAM-0970')).toBeInViewport()
  await expect(table.getByRole('columnheader').nth(1)).toBeInViewport({ ratio: 1 })
  await expect(table.getByRole('row').last()).toHaveText(/^Razem bez anulowanych499\s505,00\szł$/)
  await expect(table.getByRole('row').last()).toBeInViewport({ ratio: 1 })
})

test('LIST-30 wąska tabela: notatka schodzi pod numer i nie ginie', async ({ page }) => {
  await open(page)
  const places = line(page, 'ZAM-0998').getByText('Zadzwonić przed dostawą').filter({ visible: true })
  for (const [width, isUnder] of [[1210, false], [834, true], [600, true]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.getByRole('columnheader', { name: 'Notatka' })).toHaveCount(isUnder ? 0 : 1)
    await expect(places).toHaveCount(1)
    const [name, text] = await Promise.all([row(page, 'ZAM-0998').boundingBox(), places.boundingBox()])
    expect(Math.abs((name?.x ?? 0) - (text?.x ?? 0)) < 200).toBe(isUnder)
  }
})

test('LIST-31 brak wyników: przycisk czyści szukanie razem z polem, a strzałka wchodzi na listę', async ({ page }) => {
  await open(page, '/orders?invoice=stuck')
  await search(page).fill('nie ma takiego')
  await expect(page.getByRole('status').filter({ hasText: 'Nie ma takich zamówień.' })).toBeVisible()
  await page.getByRole('button', { name: 'Pokaż wszystkie' }).click()
  await expect(rows(page).first()).toContainText('ZAM-1000')
  await expect(search(page)).toHaveValue('')
  await expect(search(page)).toBeFocused()
  await expect(page.getByLabel('Faktura')).toHaveValue('')
  await expect(page).toHaveURL('/orders')
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-1000')).toBeFocused()
})

test('LIST-32 pusta aplikacja mówi, że nie ma jeszcze zamówień, i prowadzi do pierwszego', async ({ page }) => {
  await page.route(lists, (route) => route.fulfill({ json: { orders: [], next: null, sumCents: 0 } }))
  await page.goto('/orders')
  await expect(page.getByText('Nie ma jeszcze żadnych zamówień.')).toBeVisible()
  await page.getByRole('link', { name: 'Złóż zamówienie' }).click()
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
})

test('LIST-33 strzałka w dół nie chowa wiersza pod sumą, a strzałka w górę pod nagłówkiem', async ({ page }) => {
  await open(page)
  const isCovered = () =>
    page.evaluate(() => {
      const line = document.activeElement?.closest('tr')?.getBoundingClientRect()
      const [head, foot] = ['thead', 'tfoot'].map((part) => document.querySelector(part)?.getBoundingClientRect())
      return !line || !head || !foot || line.top < head.bottom - 1 || line.bottom > foot.top + 1
    })
  for (let step = 0; step < 25; step++) await page.keyboard.press('ArrowDown')
  await expect(row(page, 'ZAM-0976')).toBeFocused()
  expect(await isCovered()).toBe(false)
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowUp')
  await expect(row(page, 'ZAM-0996')).toBeFocused()
  expect(await isCovered()).toBe(false)
})

test('FAST-01 najechanie wczytuje szczegóły, więc kliknięcie pokazuje je bez czekania i bez drugiego pytania', async ({ page, isMobile }) => {
  test.skip(isMobile, 'iPad nie ma najechania')
  await open(page)
  const reads = countReads(page, details)
  const answer = page.waitForResponse('**/api/orders/ZAM-0995')
  await row(page, 'ZAM-0995').hover()
  await (await answer).finished()
  await page.route('**/api/**', () => {})
  await row(page, 'ZAM-0995').click()
  await expect(note(page)).toBeEditable()
  await page.waitForTimeout(200)
  expect(reads).toEqual(['/api/orders/ZAM-0995'])
  const listReads = countReads(page, lists)
  await back(page).hover()
  await page.waitForTimeout(200)
  expect(listReads).toEqual([])
})

test('FAST-02 szybki przejazd myszą po liście nic nie wczytuje', async ({ page, isMobile }) => {
  test.skip(isMobile, 'iPad nie ma najechania')
  await open(page)
  const reads = countReads(page, details)
  await rows(page).evaluateAll(async (links) => {
    for (const link of links.slice(0, 12)) {
      link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 15))
      link.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
    }
  })
  await page.waitForTimeout(300)
  expect(reads).toEqual([])
})

test('FAST-03 dotknięcie palcem zaczyna wczytywać, zanim palec się podniesie', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'tylko ekran dotykowy')
  await open(page)
  const reads = countReads(page, details)
  await row(page, 'ZAM-0995').dispatchEvent('touchstart')
  await expect.poll(() => reads).toEqual(['/api/orders/ZAM-0995'])
})

test('FAST-04 wolny serwer: kliknięcie od razu pokazuje to, co wie lista, a menu zostaje', async ({ page }) => {
  await open(page)
  const answer = await holdReads(page, details)
  await row(page, 'ZAM-0998').click()
  await expect(page.getByText('Fakturę na 702,43 zł wystawimy za chwilę.')).toBeVisible()
  await expect(page.getByText('Notatka: Zadzwonić przed dostawą')).toBeVisible()
  await expect(page.getByText('Wczytuję…')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible()
  await expect(note(page)).toHaveCount(0)
  answer()
  await expect(note(page)).toBeEditable()
})

test('FAST-05 lista wczytuje się na zapas, gdy człowiek jest jeszcze na innym ekranie', async ({ page }) => {
  const list = page.waitForResponse(lists)
  await page.goto('/')
  await (await list).finished()
  await expect(page.getByLabel('Cena (zł)')).toBeEditable()
  await page.route('**/api/**', () => {})
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await expect(rows(page).first()).toBeVisible()
})

test('FAST-06 ponowne otwarcie pokazuje pamięć od razu, a cudzą zmianę chwilę później', async ({ page }) => {
  await page.clock.install()
  await open(page)
  await row(page, 'ZAM-0994').click()
  await expect(note(page)).toHaveValue('Odbiór osobisty')
  await back(page).click()
  await someoneNotes(page.request, 'ZAM-0994', 'Od Ani')
  const answer = await holdReads(page, details)
  await page.clock.fastForward('00:06')
  await row(page, 'ZAM-0994').click()
  await expect(note(page)).toHaveValue('Odbiór osobisty')
  answer()
  await expect(note(page)).toHaveValue('Od Ani')
})

// The code of the screen of one order: the first name in development, the second one in the built application.
const screenCode = /orders\.(?:\$orderId\.tsx\?.*split|_orderId-)/

test('FAST-07 nowa wersja aplikacji na serwerze: brakujący kawałek kodu wczytuje się po cichym odświeżeniu', async ({ page }) => {
  let missing = 0
  let isOld = true
  await page.route(screenCode, (route) => {
    if (!isOld) return route.continue()
    missing += 1
    return route.fulfill({ status: 404 })
  })
  await open(page)
  await page.route('**/orders/ZAM-0997', (route) => {
    if (route.request().isNavigationRequest()) isOld = false
    return route.fallback()
  })
  await row(page, 'ZAM-0997').click()
  await expect(note(page)).toBeVisible()
  await expect(page).toHaveURL('/orders/ZAM-0997')
  expect(missing).toBeGreaterThan(0)
  expect(isOld).toBe(false)
})

test('FAST-08 ekran, którego kodu nie da się pobrać, mówi to, a menu nadal działa', async ({ page }) => {
  await page.route(screenCode, (route) => route.fulfill({ status: 404 }))
  await open(page)
  await row(page, 'ZAM-0997').click()
  await expect(page.getByRole('alert')).toContainText('Nie udało się otworzyć tego ekranu.')
  await page.getByRole('link', { name: 'Zamówienia', exact: true }).click()
  await expect(rows(page).first()).toBeVisible()
})

test('FAST-09 zamówienie z linku ładuje się także bez listy', async ({ page }) => {
  const orderId = await newOrder(page.request)
  await page.route(lists, refuse(503, 'DOWN'))
  await page.goto(`/orders/${orderId}`)
  await expect(note(page)).toBeEditable()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await breakReads(page, orderId, 503)
  await comeBack(page)
  await expect(page.getByRole('alert')).toContainText('Nie udało się odświeżyć danych.')
})

test('FAST-10 zamówienie z linku pokazuje to, co wie lista, gdy lista przyjdzie pierwsza', async ({ page }) => {
  await holdReads(page, details)
  await page.goto('/orders/ZAM-0998')
  await expect(page.getByText('Fakturę na 702,43 zł wystawimy za chwilę.')).toBeVisible()
  await expect(note(page)).toHaveCount(0)
})

test('FAST-11 adres zakupu z błędnym numerem nie pyta o niego serwera', async ({ page }) => {
  const reads = countReads(page, /api\/orders\/nonsens/)
  await page.goto('/checkout/nonsens')
  await expect(page.getByLabel('Cena (zł)')).toBeVisible()
  expect(reads).toEqual([])
})

test('FAST-12 nieudane pierwsze wczytanie zostawia to, co wie lista, a ponowienie otwiera zamówienie', async ({ page }) => {
  await open(page)
  await breakReads(page, 'ZAM-0998', 503)
  await row(page, 'ZAM-0998').click()
  const facts = [page.getByText('Fakturę na 702,43 zł wystawimy za chwilę.'), page.getByText('Notatka: Zadzwonić przed dostawą')]
  await expect(page.getByRole('alert')).toContainText('Nie udało się wczytać zamówienia. Widzisz dane z listy.')
  for (const fact of facts) await expect(fact).toBeVisible()
  await expect(note(page)).toHaveCount(0)
  await page.unroute('**/api/orders/ZAM-0998')
  const answer = await holdReads(page, details)
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(page.getByText('Wczytuję…')).toBeVisible()
  for (const fact of facts) await expect(fact).toBeVisible()
  answer()
  await expect(note(page)).toHaveValue('Zadzwonić przed dostawą')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('FAST-13 nieudane wczytanie zamówienia, którego lista nie zna, nie obiecuje danych z listy', async ({ page }) => {
  await page.route(lists, refuse(503, 'DOWN'))
  await page.route(details, refuse(503, 'DOWN'))
  await page.goto('/orders/ZAM-0998')
  await expect(page.getByRole('alert')).toContainText('Nie udało się wczytać zamówienia.')
  await expect(page.getByText('Widzisz dane z listy.')).toHaveCount(0)
})

test('FAST-14 kod ekranu przychodzi chwilę po napisie „Wczytuję…”: ekran otwiera się od razu, a nie po pół sekundy', async ({ page }) => {
  let sentAt = 0
  await page.route(screenCode, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    sentAt = Date.now()
    await route.continue()
  })
  await open(page)
  await row(page, 'ZAM-0995').click()
  await expect(page.getByText('Wczytuję…')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Zamówienie ZAM-0995' })).toBeVisible()
  expect(Date.now() - sentAt).toBeLessThan(400)
})

test('LIST-34 dwa razy większy tekst, także włączony na otwartej liście: wiersze nie zachodzą na siebie', async ({ page }) => {
  await open(page)
  const before = await rowHeight(page)
  await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'))
  await expect.poll(() => rowHeight(page)).toBe(before * 2)
  const rows = await page.getByRole('table', { name: 'Zamówienia' }).locator('tbody tr').evaluateAll((all) =>
    all.slice(0, 5).map((row) => ({ room: row.getBoundingClientRect().height, needed: Math.max(...[...row.children].map((cell) => cell.scrollHeight)) })),
  )
  expect(rows).toHaveLength(5)
  for (const { room, needed } of rows) expect(needed).toBeLessThanOrEqual(room)
})

test('LIST-35 menu, które się nie mieści, przewija się w bok, a strona nie', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 900 })
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('font-size', '200%')))
  await page.goto('/')
  const language = page.getByLabel('Język')
  await expect(language).not.toBeInViewport({ ratio: 1 })
  await expect.poll(() => page.evaluate(() => document.fonts.status === 'loaded' && [...document.fonts].some((font) => font.status === 'loaded')), 'litery są wczytane').toBe(true)
  await language.focus()
  await expect(language).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
