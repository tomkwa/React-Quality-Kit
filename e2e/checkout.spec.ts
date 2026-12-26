import { expect, test } from './test.ts'

test('ORD-01 klient widzi cenę po rabacie i dostaje fakturę na tę samą kwotę', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('45,01')
  await page.getByLabel('Rabat').selectOption('50%')
  await expect(page.getByLabel('Do zapłaty')).toHaveText('22,51 zł')
  await page.getByRole('button', { name: 'Zamów' }).click()
  await expect(page.getByText('Zamówienie przyjęte. Faktura na 22,51 zł.')).toBeVisible()
})

test('ORD-02 po zerwanym połączeniu ponowienie wysyła to samo zamówienie', async ({ page }) => {
  const sent: unknown[] = []
  await page.route('**/api/orders', async (route) => {
    sent.push(route.request().postDataJSON())
    await (sent.length === 1 ? route.abort() : route.continue())
  })
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('100')
  await page.getByRole('button', { name: 'Zamów' }).click()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy, czy zamówienie dotarło.')
  await expect(page.getByLabel('Cena (zł)')).toBeDisabled()
  await page.getByRole('button', { name: 'Ponów' }).click()
  await expect(page.getByText('Zamówienie przyjęte.')).toBeVisible()
  expect(sent[1]).toEqual(sent[0])
})

test('ORD-03 zła kwota ma podpowiedź i nie da się jej zamówić', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('abc')
  await expect(page.getByLabel('Cena (zł)')).toHaveAccessibleDescription('Podaj kwotę, na przykład 45,50.')
  await expect(page.getByRole('button', { name: 'Zamów' })).toBeDisabled()
})

test('ORD-04 po błędzie wyceny klient może policzyć cenę jeszcze raz', async ({ page }) => {
  let broken = true
  await page.route('**/api/orders/quote', (route) => (broken ? route.fulfill({ status: 503 }) : route.continue()))
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('100')
  const again = page.getByRole('button', { name: 'Policz ponownie' })
  await expect(again).toBeVisible({ timeout: 15_000 })
  broken = false
  await again.click()
  await expect(page.getByLabel('Do zapłaty')).toHaveText('100,00 zł')
  await expect(page.getByRole('button', { name: 'Zamów' })).toBeEnabled()
})

test('ORD-05 zajęty numer zamówienia prowadzi tylko do nowego zamówienia', async ({ page }) => {
  await page.route('**/api/orders', (route) => route.fulfill({ status: 409, json: { error: 'ORDER_CONFLICT' } }))
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('100')
  await page.getByRole('button', { name: 'Zamów' }).click()
  await expect(page.getByRole('alert')).toContainText('Zacznij nowe.')
  await expect(page.getByRole('button')).toHaveText(['Nowe zamówienie'])
})

test('ORD-06 bez internetu klient od razu wie, że zamówienie mogło nie dotrzeć', async ({ page, context }) => {
  await page.goto('/')
  await page.getByLabel('Cena (zł)').fill('100')
  await expect(page.getByRole('button', { name: 'Zamów' })).toBeEnabled()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Zamów' }).click()
  await expect(page.getByRole('alert')).toContainText('Nie wiemy, czy zamówienie dotarło.')
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Ponów' }).click()
  await expect(page.getByText('Zamówienie przyjęte.')).toBeVisible()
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
