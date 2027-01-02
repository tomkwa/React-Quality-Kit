import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { build } from 'vite'
import { gate } from './network.ts'
import { expect, test as base } from './test.ts'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// The form is no page of the application, so it is built here and never reaches the people who use it.
const test = base.extend<{ form: void }, { files: Map<string, string | Uint8Array> }>({
  files: [
    async ({}, use) => {
      const result = await build({
        configFile: false,
        logLevel: 'error',
        plugins: [react(), tailwindcss()],
        resolve: { alias: { '@': at('../src') } },
        build: { write: false, rollupOptions: { input: at('form/main.tsx'), output: { entryFileNames: 'form.js', assetFileNames: '[name][extname]' } } },
      })
      const { output } = [result].flat().find((one) => 'output' in one)!
      await use(new Map(output.map((file) => [file.fileName, file.type === 'chunk' ? file.code : file.source])))
    },
    { scope: 'worker' },
  ],
  form: [
    async ({ page, files }, use) => {
      const types: Record<string, string> = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' }
      await page.route(/\/form-example\//, (route) => {
        const { pathname, searchParams } = new URL(route.request().url())
        const name = pathname.split('/').at(-1)!
        if (name === 'cities') return route.fulfill({ json: cities.filter((one) => one.name.toLowerCase().startsWith(searchParams.get('q')!)) })
        const style = [...files.keys()].find((file) => file.endsWith('.css'))
        const html = `<!doctype html><html lang="pl"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Form</title><link rel="stylesheet" href="${style}"><div id="root"></div><script type="module" src="form.js"></script></html>`
        const body = name === '' ? html : files.get(name)
        return body === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: types[name.split('.').at(-1)!] ?? 'text/html', body: typeof body === 'string' ? body : Buffer.from(body) })
      })
      await page.clock.setFixedTime(new Date('2027-01-24T12:00:00Z'))
      await page.goto('/form-example/')
      await use()
    },
    { auto: true },
  ],
})

const quantity = (page: Page) => page.getByRole('textbox', { name: /^(Ilość|Quantity)/ })
const price = (page: Page) => page.getByRole('textbox', { name: /^(Cena jednostkowa|Unit price)/ })
const day = (page: Page) => page.getByRole('textbox', { name: /^(Dzień dostawy|Delivery day)/ })
const cost = (page: Page) => page.getByLabel(/^(Koszt|Cost)$/)
const city = (page: Page) => page.getByRole('combobox', { name: 'Miasto' })
const offered = (page: Page) => page.getByRole('listbox').getByRole('option')
const cities = [
  { id: 'a', name: 'Gdańsk', detail: '80-001' },
  { id: 'b', name: 'Gdynia', detail: '81-002' },
  { id: 'c', name: 'Łódź', detail: '90-003' },
]
const speakEnglish = (page: Page) => page.getByRole('combobox', { name: 'Język' }).selectOption({ label: 'English' })

test('FORM-01 ilość razy cena liczy się co do grosza, a jednostka i waluta należą do nazwy pola', async ({ page }) => {
  await expect(quantity(page)).toHaveAccessibleName('Ilość (kg)')
  await expect(price(page)).toHaveAccessibleName('Cena jednostkowa (zł / kg)')
  await quantity(page).fill('1000')
  await price(page).fill('0.00138')
  await expect(cost(page)).toHaveText(/^1,38\szł$/)
  await expect(page.getByLabel('Dwa razy tyle')).toHaveText(/^2\s000\skg, 2,76\szł$/)
  await quantity(page).fill('0,1')
  await price(page).fill('0,2')
  await expect(cost(page)).toHaveText(/^0,02\szł$/)
})

test('FORM-02 błąd zastępuje podpowiedź, jest połączony z polem i znika po poprawce', async ({ page }) => {
  await quantity(page).fill('46,255')
  await expect(quantity(page)).not.toHaveAttribute('aria-invalid', 'true')
  await page.getByRole('radio', { name: 'Metry' }).click()
  await expect(quantity(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(quantity(page)).toHaveAccessibleDescription(/^Za dużo cyfr po przecinku\. Jeśli to tysiące/)
  await quantity(page).fill('0,5')
  await expect(quantity(page)).not.toHaveAttribute('aria-invalid', 'true')
  await expect(quantity(page)).toHaveAccessibleDescription('')
  await page.getByRole('radio', { name: 'Sztuki' }).click()
  await expect(quantity(page)).toHaveAccessibleDescription('Wpisz liczbę całkowitą.')
  await day(page).fill('23.01.2027')
  await expect(day(page)).toHaveAccessibleDescription('Ten dzień już minął.')
})

test('FORM-03 dzień wpisany dowolnie pokazuje się w formacie języka aplikacji, nie przeglądarki', async ({ page }) => {
  await expect(day(page)).toHaveAttribute('placeholder', 'dd.mm.rrrr')
  await expect(day(page)).toHaveAccessibleDescription('Najwcześniej dzisiaj.')
  await day(page).pressSequentially('31/1/2027')
  await expect(day(page)).toHaveValue('31/1/2027')
  await day(page).blur()
  await expect(day(page)).toHaveValue('31.01.2027')
  await expect(day(page)).toHaveAccessibleDescription('31 sty 2027, za 7 dni')
  await speakEnglish(page)
  await expect(day(page)).toHaveValue('31/01/2027')
  await expect(day(page)).toHaveAccessibleDescription('31 Jan 2027, in 7 days')
  await day(page).fill('01022027')
  await day(page).blur()
  await expect(day(page)).toHaveValue('01/02/2027')
  await day(page).fill('30/02/2027')
  await day(page).blur()
  await expect(day(page)).toHaveValue('30/02/2027')
  await expect(day(page)).toHaveAccessibleDescription(/^Enter the day, the month and the year/)
})

test.describe('klient w Tokio', () => {
  test.use({ timezoneId: 'Asia/Tokyo' })

  test('FORM-04 dzisiaj jest dniem klienta i zmienia się o jego północy', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-31T14:59:00Z'))
    await day(page).fill('01.02.2027')
    await expect(day(page)).toHaveAccessibleDescription('1 lut 2027, jutro')
    await page.clock.setFixedTime(new Date('2027-01-31T15:00:00Z'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(day(page)).toHaveAccessibleDescription('1 lut 2027, dzisiaj')
  })
})

test('FORM-05 wybór, zgoda i przełącznik działają klawiaturą i kliknięciem w nazwę', async ({ page }) => {
  await expect(page.getByRole('radiogroup', { name: 'Jednostka' })).toBeVisible()
  const kilograms = page.getByRole('radio', { name: 'Kilogramy', exact: true })
  await kilograms.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: 'Metry', exact: true })).toBeChecked()
  await page.getByText('Sztuki', { exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Sztuki', exact: true })).toBeChecked()
  const gift = page.getByRole('checkbox', { name: 'Zapakuj na prezent', exact: true })
  await expect(gift).toHaveAccessibleDescription('Bez ceny w środku.')
  await page.getByText('Zapakuj na prezent').click()
  await expect(gift).toBeChecked()
  await gift.press('Space')
  await expect(gift).not.toBeChecked()
  const express = page.getByRole('switch', { name: 'Dostawa ekspresowa', exact: true })
  await page.getByText('Dostawa ekspresowa').click()
  await expect(express).toBeChecked()
  await page.getByText('Dostawa ekspresowa').dblclick()
  await expect(express).toBeChecked()
  await express.press('Space')
  await expect(express).not.toBeChecked()
})

test('FORM-06 zablokowany formularz nie daje się zmienić', async ({ page }) => {
  await page.getByText('Zablokuj', { exact: true }).click()
  for (const field of [quantity(page), price(page), day(page), page.getByRole('button', { name: 'Zmień' }).first()]) await expect(field).toBeDisabled()
  for (const control of [page.getByRole('radio', { name: 'Metry' }), page.getByRole('checkbox'), page.getByRole('switch', { name: 'Dostawa ekspresowa' })]) await expect(control).toBeDisabled()
  for (const name of ['Zapakuj na prezent', 'Dostawa ekspresowa', 'Metry']) await page.getByText(name, { exact: true }).click({ force: true })
  for (const control of await page.locator('fieldset [role=checkbox], fieldset [role=switch]').all()) {
    await control.click({ force: true })
    await expect(control).not.toBeChecked()
  }
  await expect(page.getByRole('radio', { name: 'Kilogramy' })).toBeChecked()
})

test('FORM-07 ciemne kolory, duży tekst i długa liczba nie chowają jednostki', async ({ page }) => {
  await page.evaluate(() => {
    document.documentElement.classList.add('dark')
    document.documentElement.style.fontSize = '200%'
  })
  await price(page).fill('123456789,123456')
  const { room, unit } = await price(page).evaluate((input) => ({ room: Number.parseFloat(getComputedStyle(input).paddingRight), unit: input.nextElementSibling!.getBoundingClientRect().width }))
  expect(room).toBeGreaterThanOrEqual(unit)
  await page.screenshot({ path: test.info().outputPath('dark.png'), fullPage: true })
})

test('FORM-08 szukanie na liście: pisanie podpowiada, strzałka i Enter wybierają, a brak wyniku jest powiedziany', async ({ page }) => {
  await city(page).pressSequentially('gd')
  await expect(offered(page)).toHaveCount(2)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(city(page)).toHaveValue('Gdynia')
  await expect(offered(page)).toHaveCount(0)
  await city(page).fill('xyz')
  await expect(page.getByText('Nie ma takiego miasta.')).toBeVisible()
})

test('FORM-09 podpowiedzi do krótszego słowa bledną, a Enter i kliknięcie nie wybierają z nich, dopóki nie przyjdą nowe', async ({ page }) => {
  const late = gate()
  await page.route(/cities\?q=gdy$/, async (route) => {
    await late.opened
    await route.fallback()
  })
  await city(page).pressSequentially('gd')
  await expect(offered(page)).toHaveCount(2)
  await city(page).press('y')
  await expect(offered(page).first()).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Enter')
  await offered(page).first().click({ force: true })
  await expect(city(page)).toHaveValue('gdy')
  late.open()
  await expect(offered(page)).toHaveText(['Gdynia81-002'])
  await city(page).press('Enter')
  await expect(city(page)).toHaveValue('Gdynia')
})

test('FORM-10 otwarta lista mieści się na ekranie i każdy może z niej wybrać', async ({ page }) => {
  await city(page).pressSequentially('gd')
  await expect(offered(page)).toHaveCount(2)
  const sizes = await offered(page).evaluateAll((all) => all.map((option) => option.getBoundingClientRect().height))
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44)
  await expect(offered(page).last()).toBeInViewport({ ratio: 1 })
})

test('FORM-11 tabela z przyciskami w środku długiej strony: strzałki chodzą po wierszach, a suma mówi całe zdanie', async ({ page }) => {
  const table = page.getByRole('table', { name: 'Paczki' })
  const change = (name: string) => table.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) }).getByRole('button', { name: 'Zmień' })
  await change('P-1').focus()
  for (let step = 0; step < 20; step++) await page.keyboard.press('ArrowDown')
  await expect(change('P-21')).toBeFocused()
  await expect(change('P-21')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(change('P-20')).toHaveAttribute('aria-pressed', 'true')
  const label = table.getByRole('rowheader', { name: /^Razem bez paczek/ })
  expect(await label.evaluate((cell) => cell.scrollWidth <= cell.clientWidth)).toBe(true)
})

test('FORM-12 duży tekst i suma na kilka linii: wiersz, na który przyszła strzałka albo Tab, nie chowa się pod nią', async ({ page }) => {
  await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'))
  const buttons = page.getByRole('table', { name: 'Paczki' }).getByRole('button', { name: 'Zmień' })
  const isSeen = () =>
    page.evaluate(() => {
      const { left, top, width, height } = document.activeElement!.getBoundingClientRect()
      return document.activeElement!.contains(document.elementFromPoint(left + width / 2, top + height - 2))
    })
  await buttons.first().focus()
  for (const key of ['ArrowDown', 'Tab']) {
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press(key)
      await expect.poll(isSeen, `${key} ${step}`).toBe(true)
    }
  }
})

test('FORM-13 pole i wybór w wierszu tabeli zostawiają sobie strzałki, a pozostałe wiersze dalej się nimi chodzi', async ({ page }) => {
  const rows = page.getByRole('table', { name: 'Paczki' }).getByRole('row').filter({ has: page.getByRole('button', { name: 'Zmień' }) })
  await rows.nth(1).getByRole('rowheader').evaluate((cell) => cell.insertAdjacentHTML('beforeend', '<button type="button" role="radio" aria-checked="false">x</button>'))
  await rows.nth(0).getByRole('rowheader').evaluate((cell) => cell.insertAdjacentHTML('beforeend', '<input type="search" aria-label="w wierszu">'))
  await page.getByLabel('w wierszu').focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByLabel('w wierszu')).toBeFocused()
  await rows.nth(0).getByRole('button', { name: 'Zmień' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(1).getByRole('button', { name: 'Zmień' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(2).getByRole('button', { name: 'Zmień' })).toBeFocused()
  await page.evaluate(() => document.querySelectorAll('tbody input, tbody [role=radio]').forEach((added) => added.remove()))
})

test('FORM-14 tabela, której brakuje tylko kilku pikseli, też daje się przewinąć klawiaturą', async ({ page }) => {
  const table = page.getByRole('table', { name: 'Paczki' })
  const frame = page.getByRole('region', { name: 'Paczki' })
  await expect(frame).toBeVisible()
  const { all, header } = await frame.evaluate((element) => ({ all: element.scrollHeight, header: innerHeight - element.clientHeight }))
  const { width } = page.viewportSize()!
  await page.setViewportSize({ width, height: all + header + 10 })
  await expect(frame).toHaveCount(0)
  await expect(table).toBeVisible()
  await page.setViewportSize({ width, height: all + header - 30 })
  await frame.focus()
  await page.keyboard.press('PageDown')
  await expect.poll(() => frame.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
})

test('FORM-15 liczby zbyt wielkie na dokładny wynik: zamiast wyniku jest kreska, a wpisany tekst zostaje', async ({ page }) => {
  await page.getByText('Sztuki', { exact: true }).click()
  await quantity(page).fill('500000000000')
  await price(page).fill('0,0001')
  await expect(page.getByRole('status', { name: 'Koszt' })).toHaveText(/^50\s000\s000,00\szł$/)
  await expect(page.getByRole('status', { name: 'Dwa razy tyle' })).toHaveText('—')
  await price(page).fill('999999999')
  await expect(page.getByRole('status', { name: 'Koszt' })).toHaveText('—')
  await expect(quantity(page)).toHaveValue('500000000000')
  await quantity(page).fill('5000000000000')
  await expect(quantity(page)).toHaveValue('5000000000000')
  await expect(price(page)).toHaveValue('999999999')
})
