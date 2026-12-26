import type { Page, Route } from '@playwright/test'
import { createApi } from '../mock/api.ts'
import { comeBack, drafts, onSave } from './accidents.ts'
import { checkScreen, expect, test } from './test.ts'

const text = { type: 'string' }
const schema = { type: 'object', required: ['name', 'price', 'version'], additionalProperties: false, properties: { name: text, price: text, version: text } }
const responses = { 200: { content: { 'application/json': { schema } } } }
const contract = { paths: { '/boxes/{id}': { get: { responses }, put: { responses } } } }
type Box = { name: string; price: string }

async function openBoxes(page: Page) {
  const removed = new Set<string>()
  const api = createApi(
    contract,
    () => new Map<string, Box>([['1', { name: 'Kubek', price: '45' }], ['2', { name: 'Kawa', price: '52' }]]),
    (route, { params: { id = '' }, body, state }) => {
      if (route.startsWith('GET')) return removed.has(id) ? undefined : state.get(id)
      if (Number(body.price) < 10) return 'TOO_CHEAP'
      state.set(id, body)
      return undefined
    },
  )
  const url = (id: string) => new URL(`http://mock/boxes/${id}`)
  const read = (id = '1') => api('GET', url(id), undefined)[1] as Box & { version: string }
  let writes = 0
  let isLost = false
  await page.route('**/api/boxes/*', async (route) => {
    const request = route.request()
    if (request.method() === 'PUT') writes += 1
    const [status, json] = api(request.method(), new URL(request.url().replace('/api', '')), request.postDataJSON(), '', request.headers())
    if (request.method() === 'GET' || !isLost) return route.fulfill({ status, json })
    isLost = false
    await route.abort()
  })
  await page.goto('/e2e/two-fields/')
  await expect(page.getByLabel('Nazwa')).toHaveValue('Kubek')
  await checkScreen(page)
  return {
    name: page.getByLabel('Nazwa'),
    price: page.getByLabel('Cena'),
    save: page.getByRole('button', { name: 'Zapisz zmiany' }),
    alert: page.getByRole('alert'),
    dialog: page.getByRole('dialog'),
    read,
    writes: () => writes,
    remove: () => removed.add('1'),
    loseNextAnswer: () => (isLost = true),
    other: page.getByRole('button', { name: 'Drugie pudełko' }),
    ania: (change: Partial<Box>, id = '1') => {
      const { version, ...box } = read(id)
      api('PUT', url(id), { ...box, ...change }, '', { 'if-match': `"${version}"`, 'idempotency-key': crypto.randomUUID() })
    },
  }
}

test('ktoś zmienił inne pole: widać co, moja zmiana czeka, a po zapisie zostają obie', async ({ page }) => {
  const { name, price, save, alert, read, ania } = await openBoxes(page)
  await name.fill('Kubek zimowy')
  ania({ price: '49' })
  await save.click()
  await expect(alert).toContainText('Ktoś zmienił inne pole')
  await expect(alert).toContainText('Cena: 45 → 49.')
  await expect(price).toHaveValue('49')
  await expect(price).toHaveAccessibleDescription('Zmienił ktoś inny: 45 → 49')
  await expect(name).toHaveValue('Kubek zimowy')
  await expect(name).toHaveAccessibleDescription('Twoja zmiana — jeszcze niezapisana')
  expect(read()).toMatchObject({ name: 'Kubek', price: '49' })
  await checkScreen(page)
  await page.getByRole('button', { name: 'Zapisz moją zmianę' }).click()
  await expect(page.getByText(/^Zapisano zmiany · \d\d:\d\d\.$/)).toBeVisible()
  expect(read()).toMatchObject({ name: 'Kubek zimowy', price: '49' })
})

test('ktoś zmienił to samo pole: nic się nie zapisuje, dopóki człowiek nie wybierze', async ({ page }) => {
  const { price, save, dialog, read, ania } = await openBoxes(page)
  await price.fill('42')
  ania({ name: 'Kubek Ani', price: '49' })
  await save.click()
  await expect(dialog).toContainText('Ktoś zmienił to samo pole')
  await expect(dialog).toContainText('Wcześniej było: 45')
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*42/ })).toBeChecked()
  await expect(dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*49/ })).not.toBeChecked()
  await checkScreen(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Zapis wstrzymany — wymagany wybór')).toBeVisible()
  await expect(page.getByRole('button')).toHaveText(['Drugie pudełko', 'Wybierz wartość'])
  await checkScreen(page)
  expect(read()).toMatchObject({ price: '49' })
  await price.press('Enter')
  await expect(dialog).toBeVisible()
  expect(read()).toMatchObject({ price: '49' })
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  expect(read()).toMatchObject({ name: 'Kubek Ani', price: '42' })
})

test('dane zmieniły się znowu przy otwartym oknie: nic nie ginie, a okno pyta jeszcze raz', async ({ page }) => {
  const { price, save, dialog, read, ania } = await openBoxes(page)
  await price.fill('42')
  ania({ price: '49' })
  await save.click()
  await expect(dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*49/ })).toBeVisible()
  ania({ price: '99' })
  const refreshed = page.waitForResponse((response) => response.request().method() === 'GET')
  await comeBack(page)
  await refreshed
  await page.waitForTimeout(200)
  await expect(dialog).toContainText('49')
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*99/ })).toBeVisible()
  await expect(dialog).toContainText('Wcześniej było: 49')
  expect(read()).toMatchObject({ price: '99' })
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  expect(read()).toMatchObject({ price: '42' })
})

test('wybór w oknie nie przechodzi na inny dokument', async ({ page }) => {
  const { name, save, dialog, other, ania } = await openBoxes(page)
  const theirs = dialog.getByRole('radio', { name: /Użyj zapisanej wartości/ })
  await name.fill('Mój')
  ania({ name: 'Ani' })
  await save.click()
  await theirs.check()
  await page.keyboard.press('Escape')
  await other.click()
  await expect(name).toHaveValue('Kawa')
  await name.fill('Mój drugi')
  ania({ name: 'Ani druga' }, '2')
  await comeBack(page)
  await page.getByRole('button', { name: 'Wybierz wartość' }).click()
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*Mój drugi/ })).toBeChecked()
})

test('wybór samej zapisanej wartości niczego nie wysyła i kasuje szkic', async ({ page }) => {
  const { price, save, dialog, read, writes, ania } = await openBoxes(page)
  await price.fill('42')
  ania({ price: '49' })
  await save.click()
  await dialog.getByRole('radio', { name: /Użyj zapisanej wartości/ }).check()
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(page.getByText('Odrzucono zmiany. Widzisz aktualne dane.')).toBeVisible()
  await expect(price).toHaveValue('49')
  expect(writes()).toBe(1)
  await page.reload()
  await expect(price).toHaveValue('49')
  await expect(page.getByText('Brak niezapisanych zmian')).toBeVisible()
  expect(read()).toMatchObject({ price: '49' })
})

test('dwa sporne pola rozstrzyga się osobno', async ({ page }) => {
  const { name, price, save, dialog, read, ania } = await openBoxes(page)
  await name.fill('Mój')
  await price.fill('42')
  ania({ name: 'Ani', price: '49' })
  await save.click()
  await dialog.getByRole('group', { name: 'Nazwa' }).getByRole('radio', { name: /Użyj zapisanej wartości/ }).check()
  await checkScreen(page)
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  expect(read()).toMatchObject({ name: 'Ani', price: '42' })
  await name.fill('Mój')
  ania({ name: 'Od Ani' })
  await save.click()
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*Mój/ })).toBeChecked()
})

test('odświeżenie w tle nie rusza wpisanego tekstu, nie otwiera okna i od razu mówi o zmianie', async ({ page }) => {
  const { name, price, alert, dialog, ania } = await openBoxes(page)
  ania({ price: '47' })
  await comeBack(page)
  await expect(price).toHaveValue('47')
  await name.fill('Mój')
  ania({ name: 'Ani' })
  await comeBack(page)
  await expect(alert).toContainText('Zapis wstrzymany')
  await expect(name).toHaveValue('Mój')
  await expect(dialog).toHaveCount(0)
})

test('powrót do starej wartości po cudzej zmianie nie udaje, że wszystko jest zapisane', async ({ page }) => {
  const { price, save, dialog, read, ania } = await openBoxes(page)
  await price.fill('42')
  ania({ price: '49' })
  await save.click()
  await dialog.getByRole('button', { name: 'Wróć do formularza' }).click()
  await price.fill('45')
  await expect(page.getByText('Zapis wstrzymany — wymagany wybór')).toBeVisible()
  await price.fill('49')
  await expect(page.getByText('Brak niezapisanych zmian')).toBeVisible()
  expect(read()).toMatchObject({ price: '49' })
})

test('pole, w którym ktoś zapisał to samo, przestaje być moją zmianą', async ({ page }) => {
  const { name, price, alert, ania } = await openBoxes(page)
  await name.fill('Kubek zimowy')
  await price.fill('42')
  ania({ price: '42' })
  await comeBack(page)
  await expect(alert).toContainText('Cena: 45 → 42.')
  ania({ price: '99' })
  await comeBack(page)
  await expect(price).toHaveValue('99')
  await expect(name).toHaveValue('Kubek zimowy')
  await expect(page.getByText('Zapis wstrzymany')).toHaveCount(0)
})

test('odmowa reguły mówi, co poprawić, a po poprawce prosi o ponowny zapis', async ({ page }) => {
  const { price, save, alert, read } = await openBoxes(page)
  await price.fill('5')
  await save.click()
  await expect(alert).toContainText('Najniższa cena to 10.')
  await checkScreen(page)
  await price.fill('12')
  await expect(page.getByText('Poprawione, zapisz ponownie')).toBeVisible()
  await expect(alert).toHaveCount(0)
  await save.click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  expect(read()).toMatchObject({ price: '12' })
})

test('po odrzuceniu zmian odmowa nie wraca do następnej poprawki', async ({ page }) => {
  const { price, save, alert, dialog } = await openBoxes(page)
  await price.fill('5')
  await save.click()
  await expect(alert).toContainText('Najniższa cena to 10.')
  await page.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await dialog.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await expect(page.getByText('Odrzucono zmiany.')).toBeVisible()
  await price.fill('12')
  await expect(page.getByText('Masz niezapisane zmiany')).toBeVisible()
  await save.click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
})

test('odmowa po cudzej zmianie: człowiek zawsze widzi powód', async ({ page }) => {
  const { name, price, save, alert, dialog, ania } = await openBoxes(page)
  const refuse = (change: () => void) =>
    page.route('**/api/boxes/1', async (route) => {
      if (route.request().method() === 'GET') return route.fallback()
      change()
      await route.fulfill({ status: 409, json: { error: 'TOO_CHEAP' } })
    }, { times: 2 })
  await refuse(() => {
    ania({ price: '49' })
    ania({ price: '45' })
  })
  await price.fill('42')
  await save.click()
  await expect(alert).toContainText('Nie można zapisać')
  await expect(alert).toContainText('Najniższa cena to 10.')
  await checkScreen(page)
  await refuse(() => ania({ name: 'Kubek Ani' }))
  await save.click()
  await expect(alert).toContainText('Ktoś zmienił inne pole')
  await expect(alert).toContainText('Najniższa cena to 10.')
  await expect(name).toHaveValue('Kubek Ani')
  await refuse(() => ania({ price: '49' }))
  await page.getByRole('button', { name: 'Zapisz moją zmianę' }).click()
  await expect(alert).toContainText('Zapis wstrzymany')
  await expect(alert).toContainText('Najniższa cena to 10.')
  await expect(dialog).toHaveCount(0)
})

const finish = (page: Page) => page.getByRole('button', { name: 'Sprawdź i dokończ' })
const answerSaves = (page: Page, ...answers: ((route: Route) => Promise<unknown>)[]) => onSave(page, (route, turn) => (answers[turn - 1] ?? ((last: Route) => last.fallback()))(route))
const lose = (route: Route) => route.abort()
const refuse = (status: number, error?: string) => (route: Route) => route.fulfill(error ? { status, json: { error } } : { status, body: '<html>' })

test('brak prawa: przy pierwszym wysłaniu nic nie zapisano, przy powtórce dalej nie wiemy', async ({ page }) => {
  const { name, save, alert, read } = await openBoxes(page)
  await answerSaves(page, refuse(403, 'FORBIDDEN'), lose, refuse(403, 'FORBIDDEN'))
  await name.fill('Mój')
  await save.click()
  await expect(alert).toContainText('Nie masz prawa tego zapisać.')
  await expect(name).toHaveValue('Mój')
  await expect(name).toBeEnabled()
  await checkScreen(page)
  await save.click()
  await expect(alert).toContainText('Nie dostaliśmy odpowiedzi.')
  await finish(page).click()
  await expect(alert).toContainText('Nie masz teraz prawa tego sprawdzić.')
  await expect(name).toBeDisabled()
  await finish(page).click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  expect(read()).toMatchObject({ name: 'Mój' })
})

test('za duża treść i zły format znaczą „nie zapisano” także przy powtórce, więc człowiek nie utknie', async ({ page }) => {
  const { name, save, alert } = await openBoxes(page)
  await answerSaves(page, lose, refuse(413), lose, refuse(415, 'UNSUPPORTED_MEDIA_TYPE'))
  await name.fill('Za długie')
  await save.click()
  await finish(page).click()
  await expect(alert).toContainText('Skróć treść i zapisz ponownie.')
  await name.fill('Krótkie')
  await expect(page.getByText('Poprawione, zapisz ponownie')).toBeVisible()
  await save.click()
  await finish(page).click()
  await expect(alert).toContainText('Odśwież stronę, Twoje wpisy wrócą')
  await page.reload()
  await expect(name).toHaveValue('Krótkie')
  await save.click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
})

test('zapis się udał, ale ktoś potem usunął dokument: człowiek dowiaduje się jednego i drugiego', async ({ page }) => {
  const { name, save, remove, loseNextAnswer } = await openBoxes(page)
  const missing = page.getByText('Nie ma tu nic do pokazania.')
  loseNextAnswer()
  await name.fill('Mój')
  await save.click()
  await expect(finish(page)).toBeVisible()
  remove()
  await page.reload()
  await expect(missing).toBeVisible()
  await expect(page.getByText('Nie wiemy, czy udało się zapisać zmiany')).toBeVisible()
  await finish(page).click()
  await expect(page.getByRole('status')).toContainText('Zapisano zmiany, ale tego już nie ma.')
  await checkScreen(page)
  expect(await drafts(page)).toEqual([])
  await page.getByRole('button', { name: 'Wczytaj ponownie' }).click()
  await expect(missing).toBeVisible()
})

test('dokumentu nie ma już zaraz po pierwszym wysłaniu: zapis się udał i człowiek to wie', async ({ page }) => {
  const { name, save, remove } = await openBoxes(page)
  await answerSaves(page, (route) => {
    remove()
    return refuse(410, 'GONE')(route)
  })
  await name.fill('Mój')
  await save.click()
  await expect(page.getByText('Zapisano zmiany, ale tego już nie ma.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await drafts(page)).toEqual([])
  await checkScreen(page)
})

test('zapis, który niczego nie zmienił, też jest zapisany, choć wersja stoi', async ({ page }) => {
  const { name, save, read } = await openBoxes(page)
  await answerSaves(page, (route) => route.fulfill({ json: read() }))
  await name.fill('Kubek ')
  await save.click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  await expect(name).toHaveValue('Kubek')
  expect(await drafts(page)).toEqual([])
})

test('„zapisano” znika, gdy ktoś potem zmienił dokument', async ({ page }) => {
  const { name, price, save, ania } = await openBoxes(page)
  await name.fill('Mój')
  await save.click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  ania({ price: '49' })
  await comeBack(page)
  await expect(price).toHaveValue('49')
  await expect(page.getByText(/^Zapisano zmiany/)).toHaveCount(0)
  await expect(page.getByText('Brak niezapisanych zmian')).toBeVisible()
})

test('każdy dokument ma swój szkic i swój komunikat', async ({ page }) => {
  const { name, save, other } = await openBoxes(page)
  await name.fill('Kubek 2')
  await save.click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  await name.fill('Szkic pierwszego')
  await other.click()
  await expect(name).toHaveValue('Kawa')
  await expect(page.getByText('Brak niezapisanych zmian')).toBeVisible()
  await other.click()
  await expect(name).toHaveValue('Szkic pierwszego')
})

test('cofnięta ręcznie zmiana przestaje być zmianą', async ({ page }) => {
  const { name, save } = await openBoxes(page)
  await name.fill('Mój')
  await expect(page.getByText('Masz niezapisane zmiany')).toBeVisible()
  await name.fill('Kubek')
  await expect(page.getByText('Brak niezapisanych zmian')).toBeVisible()
  await expect(save).toBeDisabled()
})

test('z klawiatury: okno bierze fokus, Escape go oddaje, a po odrzuceniu fokus nie ginie', async ({ page }) => {
  const { name, save, dialog, ania } = await openBoxes(page)
  await name.fill('Mój')
  ania({ name: 'Ani' })
  await save.focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość/ })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Wybierz wartość' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość/ })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(dialog.getByRole('radio', { name: /Użyj zapisanej wartości/ })).toBeChecked()
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).press('Enter')
  await expect(save).toBeFocused()
  await name.fill('Mój')
  await page.getByRole('button', { name: 'Odrzuć moje zmiany' }).press('Enter')
  await expect(dialog.getByRole('button', { name: 'Zostań przy zmianach' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Odrzuć moje zmiany' })).toBeFocused()
  await page.keyboard.press('Enter')
  await dialog.getByRole('button', { name: 'Odrzuć moje zmiany' }).press('Enter')
  await expect(save).toBeFocused()
})

test('na niskim ekranie pasek zostaje na dole, a okno się przewija', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 420 })
  const { name, price, save, dialog, read, ania } = await openBoxes(page)
  await name.fill('Mój')
  await price.fill('42')
  await checkScreen(page)
  ania({ name: 'Ani', price: '49' })
  await save.click()
  await dialog.getByRole('group', { name: 'Cena' }).getByRole('radio', { name: /Użyj zapisanej wartości/ }).check()
  await checkScreen(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await checkScreen(page)
  await page.getByRole('button', { name: 'Wybierz wartość' }).click()
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(page.getByText(/^Zapisano zmiany/)).toBeVisible()
  expect(read()).toMatchObject({ name: 'Mój', price: '49' })
})
