import type { Locator, Page } from '@playwright/test'
import { change, comeBack, drafts, gate, loseAnswer, onSave } from './accidents.ts'
import { checkScreen, expect, test } from './test.ts'

const list = '/e2e/trials/?screen=parcels'
const details = '/e2e/trials/?screen=parcel&id=1'

const row = (page: Page, id: number | string) => page.getByRole('group', { name: `Paczka ${id}`, exact: true })
const ship = (place: Locator) => place.getByRole('button', { name: 'Oznacz jako wysłane' })
const undo = (place: Locator) => place.getByRole('button', { name: 'Cofnij' })
const finish = (place: Locator) => place.getByRole('button', { name: 'Sprawdź i dokończ' })
const isShipped = (place: Locator) => expect(place.getByRole('button', { name: 'Wysłane', exact: true })).toBeDisabled()
const isDone = (place: Locator) => expect(place.getByText(/^Zapisano /)).toBeVisible()
const read = async (page: Page, id: number | string = 1) => (await page.request.get(`/api/trials/parcels/${id}`)).json()
const someoneWrites = (page: Page, path: string, data: Record<string, unknown>, id = 1) => change(page.request, `/trials/parcels/${id}`, { method: 'PUT', path, data })

async function open(page: Page, screen: string) {
  await page.goto(screen)
  await expect(ship(row(page, 1))).toBeEnabled()
  await checkScreen(page)
}

// The buttons are as wide as their texts, so they are measured in the font people see.
async function middleOf(button: Locator) {
  await button.page().evaluate(async () => {
    await document.fonts.ready
  })
  const box = await button.boundingBox()
  if (!box) throw new Error('The button is not on the screen')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const parts = (page: Page) => {
  const note = page.getByRole('form', { name: 'Notatka do paczki' })
  const address = page.getByRole('form', { name: 'Adres' })
  return {
    note,
    noteField: page.getByLabel('Notatka', { exact: true }),
    saveNote: note.getByRole('button', { name: 'Zapisz notatkę' }),
    address,
    nameField: page.getByLabel('Odbiorca'),
    cityField: page.getByLabel('Miasto'),
    saveAddress: address.getByRole('button', { name: 'Zapisz adres' }),
    dialog: page.getByRole('dialog'),
    choose: note.getByRole('button', { name: 'Wybierz wartość' }),
  }
}

for (const wait of [300, 700, 1500])
  test(`drugie dotknięcie w to samo miejsce po ${wait / 1000} s niczego nie cofa ani nie powtarza`, async ({ page, hasTouch }) => {
    await open(page, list)
    const parcel = row(page, 1)
    let isLost = false
    const sent = await onSave(page, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 200))
      if (!isLost) return route.continue()
      isLost = false
      await loseAnswer(route)
    })
    const touchTwice = async (button: Locator) => {
      const { x, y } = await middleOf(button)
      const touch = () => (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
      await touch()
      await page.waitForTimeout(wait)
      await touch()
      await page.waitForTimeout(500)
      await checkScreen(page)
    }
    await touchTwice(ship(parcel))
    await isShipped(parcel)
    expect(sent.map(({ body }) => body)).toEqual([{ isSent: true }])
    await touchTwice(undo(parcel))
    await expect(ship(parcel)).toBeEnabled()
    expect(sent.map(({ body }) => body)).toEqual([{ isSent: true }, { isSent: false }])
    await ship(parcel).click()
    await isShipped(parcel)
    isLost = true
    await undo(parcel).click()
    await expect(finish(parcel)).toBeEnabled()
    await touchTwice(finish(parcel))
    await expect(ship(parcel)).toBeEnabled()
    expect(sent.map(({ body }) => body).slice(2)).toEqual([{ isSent: true }, { isSent: false }, { isSent: false }])
    expect(sent[4]).toEqual(sent[3])
    expect(await read(page)).toMatchObject({ isSent: false, version: '4.0' })
  })

test('szybkie klikanie całej kolumny z góry na dół, dwa razy, niczego nie cofa', async ({ page }) => {
  await open(page, list)
  const sent = await onSave(page, (route) => route.continue())
  const ids = [1, 2, 3, 4, 5, 6]
  const spots = await Promise.all(ids.map((id) => middleOf(ship(row(page, id)))))
  for (const { x, y } of [...spots, ...spots]) await page.mouse.click(x, y)
  for (const id of ids.slice(0, 5)) await isShipped(row(page, id))
  await expect(row(page, 6).getByRole('alert')).toContainText('Nie można zapisać. Brakuje miasta. Uzupełnij adres.')
  await expect(ship(row(page, 6))).toBeEnabled()
  await checkScreen(page)
  expect(sent.every(({ body }) => (body as { isSent: boolean }).isSent)).toBe(true)
  for (const id of ids) expect(await read(page, id)).toMatchObject(id < 6 ? { isSent: true, version: '1.0' } : { isSent: false, version: '0.0' })
  expect(await drafts(page)).toEqual([])
})

test('kilka wierszy zapisywanych naraz: każdy mówi o sobie, a niepewny nie zatrzymuje innych', async ({ page }) => {
  await open(page, list)
  const answers = gate()
  const [slow, unsure, last, quick] = [row(page, 1), row(page, 2), row(page, 3), row(page, 4)]
  await onSave(page, async (route, turn) => {
    if (turn > 3) return route.continue()
    await answers.opened
    await (turn === 2 ? loseAnswer(route) : route.continue())
  })
  for (const one of [slow, unsure, last]) await ship(one).click()
  for (const one of [slow, unsure, last]) await expect(one.getByRole('button', { name: 'Zapisywanie…' })).toBeDisabled()
  await ship(quick).click()
  await isShipped(quick)
  await isDone(quick)
  await checkScreen(page)
  answers.open()
  for (const one of [slow, last]) await isDone(one)
  await expect(unsure.getByRole('alert')).toContainText('Nie wiemy, czy udało się zapisać wysyłkę.')
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(undo(unsure)).toBeDisabled()
  await expect(undo(slow)).toBeEnabled()
  await checkScreen(page)
  await finish(unsure).click()
  await expect(unsure.getByText(/^Zapisano wysyłkę .*Tylko raz\.$/)).toBeVisible()
  await isShipped(unsure)
  expect(await read(page, 2)).toMatchObject({ isSent: true, version: '1.0' })
})

const unfinished = (page: Page, name = 'Niepewny zapis · 1') => page.getByRole('button', { name })

test('filtr ukrył niepewny wiersz: widać, że coś czeka, i da się to dokończyć na miejscu', async ({ page }) => {
  await open(page, list)
  const sent = await onSave(page, (route, turn) => (turn > 1 ? route.continue() : loseAnswer(route)))
  await ship(row(page, 2)).click()
  await expect(finish(row(page, 2))).toBeEnabled()
  await expect(unfinished(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Do wysłania' }).click()
  await comeBack(page)
  await expect(row(page, 2)).toHaveCount(0)
  await expect(unfinished(page)).toBeVisible()
  await checkScreen(page)
  await page.getByRole('button', { name: 'Szczegóły' }).click()
  await expect(ship(row(page, 1))).toBeEnabled()
  await page.reload()
  await unfinished(page).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Paczka 2')).toBeVisible()
  await checkScreen(page)
  await finish(dialog).click()
  await isDone(dialog)
  await dialog.getByRole('button', { name: 'Zamknij', exact: true }).click()
  await expect(unfinished(page)).toHaveCount(0)
  expect(sent[1]).toEqual(sent[0])
  expect(await read(page, 2)).toMatchObject({ isSent: true, version: '1.0' })
  expect(await drafts(page)).toEqual([])
})

test('wiersz, który znika w trakcie zapisu, nie udaje niepewnego', async ({ page }) => {
  await open(page, list)
  const answer = gate()
  await onSave(page, async (route) => {
    await answer.opened
    await route.continue()
  })
  await ship(row(page, 2)).click()
  await page.getByRole('button', { name: 'Tylko wysłane' }).click()
  await expect(row(page, 2)).toHaveCount(0)
  await expect(unfinished(page)).toHaveCount(0)
  answer.open()
  await isShipped(row(page, 2))
  await expect(unfinished(page)).toHaveCount(0)
})

for (const isUndo of [false, true])
  test(`odświeżenie w trakcie ${isUndo ? 'cofania' : 'zapisu'}: wiersz wraca jako niepewny i kończy ten sam zapis`, async ({ page }) => {
    if (isUndo) await someoneWrites(page, '/sent', { isSent: true })
    await page.goto(list)
    const parcel = row(page, 1)
    const press = isUndo ? undo(parcel) : ship(parcel)
    await expect(press).toBeEnabled()
    const place = await middleOf(press)
    const sent = await onSave(page, (route, turn) => (turn > 1 ? route.continue() : route.fetch()))
    await press.click()
    await expect.poll(async () => (await read(page)).isSent).toBe(!isUndo)
    await page.reload()
    await expect(parcel.getByRole('alert')).toContainText('Nie wiemy')
    await expect(parcel.getByRole('button', { name: 'Zapisywanie…' })).toHaveCount(0)
    await expect(isUndo ? ship(parcel) : undo(parcel)).toBeDisabled()
    expect(await middleOf(finish(parcel)), 'dokończenie jest tam, gdzie kliknięto').toEqual(place)
    await checkScreen(page)
    await finish(parcel).click()
    await isDone(parcel)
    await expect(isUndo ? ship(parcel) : undo(parcel)).toBeEnabled()
    expect(sent[1]).toEqual(sent[0])
    expect(await read(page)).toMatchObject({ isSent: !isUndo, version: isUndo ? '2.0' : '1.0' })
  })

test('wiersz z listy nie pobiera dokumentu osobno, a po zapisie nie czeka na nową listę', async ({ page }) => {
  const single: string[] = []
  page.on('request', (request) => request.method() === 'GET' && /parcels\/\d/.test(request.url()) && single.push(request.url()))
  await open(page, list)
  const late = gate()
  await page.route('**/api/trials/parcels', async (route) => {
    await late.opened
    await route.continue()
  })
  await ship(row(page, 1)).click()
  await isShipped(row(page, 1))
  await undo(row(page, 1)).click()
  await expect(ship(row(page, 1))).toBeEnabled()
  await isDone(row(page, 1))
  await ship(row(page, 1)).click()
  await isShipped(row(page, 1))
  late.open()
  await page.unrouteAll({ behavior: 'wait' })
  await someoneWrites(page, '/sent', { isSent: false })
  await comeBack(page)
  await expect(ship(row(page, 1))).toBeEnabled()
  expect(single).toEqual([])
  expect(await read(page)).toMatchObject({ isSent: false, version: '4.0' })
})

test('ktoś zrobił to samo wcześniej: wiersz mówi o tym od razu, a lista się odświeża', async ({ page }) => {
  await open(page, list)
  await someoneWrites(page, '/sent', { isSent: true })
  await someoneWrites(page, '/address', { name: 'Anna', city: 'Gdynia' })
  const late = gate()
  await page.route('**/api/trials/parcels', async (route) => {
    await late.opened
    await route.continue()
  })
  await ship(row(page, 1)).click()
  await expect(row(page, 1).getByRole('status')).toContainText('Ktoś inny już to zrobił.')
  await isShipped(row(page, 1))
  await checkScreen(page)
  late.open()
  await expect(page.getByRole('listitem').first()).toContainText('Anna')
  await expect(undo(row(page, 1))).toBeEnabled()
})

test('ktoś zmienił w dokumencie coś, czego czynność nie dotyczy: jedno kliknięcie wystarcza', async ({ page }) => {
  await open(page, list)
  const sent = await onSave(page, (route) => route.continue())
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await ship(row(page, 1)).click()
  await isDone(row(page, 1))
  await isShipped(row(page, 1))
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(sent.map(({ version }) => version)).toEqual(['"0.0"', '"1.0"'])
  expect(sent[1]?.id).not.toBe(sent[0]?.id)
  expect(await read(page)).toMatchObject({ isSent: true, note: 'Pilne', version: '2.0' })
})

test('trzy części jednego dokumentu zapisane w tej samej chwili: żadna nie dostaje fałszywej odmowy', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, address, nameField, saveAddress } = parts(page)
  await noteField.fill('Kruche')
  await nameField.fill('Ania B.')
  const buttons = await Promise.all([saveNote, saveAddress, ship(row(page, 1))].map((button) => button.elementHandle()))
  await page.evaluate((all) => all.forEach((button) => (button as HTMLElement).click()), buttons)
  for (const part of [note, address, row(page, 1)]) await isDone(part)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await checkScreen(page)
  expect(await read(page)).toMatchObject({ note: 'Kruche', name: 'Ania B.', isSent: true, version: '3.0' })
})

test('niepewny zapis jednej części nie rusza drugiej, a potem kończy się bez odmowy', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, address, nameField, saveAddress } = parts(page)
  await noteField.fill('Kruche')
  await nameField.fill('Ania B.')
  const sent = await onSave(page, (route, turn) => (turn > 1 ? route.continue() : route.abort()))
  await saveNote.click()
  await expect(note.getByRole('alert')).toContainText('Nie wiemy, czy udało się zapisać notatkę')
  await expect(address.getByText('Masz niezapisane zmiany')).toBeVisible()
  await expect(nameField).toBeEnabled()
  await saveAddress.click()
  await isDone(address)
  await expect(note.getByRole('alert')).toContainText('Nie wiemy')
  await expect(noteField).toHaveValue('Kruche')
  await checkScreen(page)
  await finish(note).click()
  await isDone(note)
  await isDone(address)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(sent.map(({ version }) => version)).toEqual(['"0.0"', '"0.0"', '"0.0"', '"1.0"'])
  expect(await read(page)).toMatchObject({ note: 'Kruche', name: 'Ania B.', version: '2.0' })
})

test('spóźniona odpowiedź jednej części nie przywraca starej wartości w drugiej', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, address, nameField, saveAddress } = parts(page)
  await noteField.fill('Kruche')
  await nameField.fill('Ania B.')
  const late = gate()
  await onSave(page, async (route, turn) => {
    if (turn > 1) return route.continue()
    const response = await route.fetch()
    await late.opened
    await route.fulfill({ response })
  })
  await saveNote.click()
  await expect.poll(async () => (await read(page)).version).toBe('1.0')
  await saveAddress.click()
  await isDone(address)
  const reading = gate()
  await page.route('**/api/trials/parcels/1', async (route) => {
    await reading.opened
    await route.continue()
  })
  late.open()
  await isDone(note)
  await expect(nameField).toHaveValue('Ania B.')
  await isDone(address)
  reading.open()
})

test('dokument zmienia się przy każdej próbie: zapis nie próbuje bez końca, a człowiek wie, że nic nie zapisano', async ({ page }) => {
  await open(page, details)
  const { address, nameField, saveAddress } = parts(page)
  const sent = await onSave(page, async (route) => {
    await someoneWrites(page, '/note', { note: `Zmiana ${sent.length}` })
    await route.continue()
  })
  await nameField.fill('Ania B.')
  await saveAddress.click()
  await expect(saveAddress).toBeEnabled({ timeout: 15_000 })
  await expect(nameField).toHaveValue('Ania B.')
  await expect(address.getByText(/^Zapisano/)).toHaveCount(0)
  expect(sent.length).toBe(6)
  expect(await read(page)).toMatchObject({ name: 'Ania' })
})

test('konflikt przychodzi, gdy człowiek pisze w innej części: okno się nie otwiera, a pisanie trwa', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, nameField, cityField, dialog, choose } = parts(page)
  const answer = gate()
  await onSave(page, async (route, turn) => {
    if (turn === 1) await answer.opened
    await route.continue()
  })
  await noteField.fill('Kruche')
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await saveNote.click()
  await nameField.fill('')
  await nameField.pressSequentially('Ania ')
  answer.open()
  await expect(note.getByRole('alert')).toContainText('Ktoś zmienił to samo pole: Notatka.')
  await expect(nameField).toBeFocused()
  await page.keyboard.type('Nowak')
  await expect(nameField).toHaveValue('Ania Nowak')
  await expect(dialog).toHaveCount(0)
  await checkScreen(page)
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await read(page)).name).toBe('Ania Nowak')
  expect(await read(page)).toMatchObject({ note: 'Pilne', city: 'Gdynia' })
  await expect(cityField).toHaveValue('Gdynia')
  await choose.click()
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*Kruche/ })).toBeChecked()
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await isDone(note)
  expect(await read(page)).toMatchObject({ note: 'Kruche', name: 'Ania Nowak' })
})

test('konflikt przychodzi, gdy człowiek czeka na miejscu, choć wcześniej pisał gdzie indziej: okno się otwiera', async ({ page }) => {
  await open(page, details)
  const { noteField, saveNote, nameField, dialog } = parts(page)
  await noteField.fill('Kruche')
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await nameField.fill('Ania B.')
  // Safari on an iPad leaves the focus where it was when a button is touched.
  await saveNote.dispatchEvent('click', { detail: 1 })
  await expect(dialog).toContainText('Ktoś zmienił to samo pole')
  await checkScreen(page)
})

test('wybór z zamkniętego okna nie czeka na następny konflikt', async ({ page }) => {
  await open(page, details)
  const { noteField, saveNote, dialog } = parts(page)
  await noteField.fill('Kruche')
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await saveNote.click()
  await dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*Pilne/ }).check()
  await page.keyboard.press('Escape')
  await someoneWrites(page, '/note', { note: '' })
  await comeBack(page)
  await expect(saveNote).toBeEnabled()
  await someoneWrites(page, '/note', { note: 'Znowu pilne' })
  await saveNote.click()
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*Kruche/ })).toBeChecked()
})

test('po odmowie liczy się nowy odczyt, a nie ten, który zaczął się wcześniej', async ({ page }) => {
  await open(page, details)
  const { noteField, saveNote, dialog } = parts(page)
  const [old, late] = [gate(), gate()]
  await page.route('**/api/trials/parcels/1', async (route) => {
    const response = await route.fetch({ maxRetries: 3 })
    old.open()
    await late.opened
    await route.fulfill({ response }).catch(() => {})
  }, { times: 1 })
  await comeBack(page)
  await old.opened
  await noteField.fill('Kruche')
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await saveNote.click()
  await expect(dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*Pilne/ })).toBeVisible()
  late.open()
})

test('po zamknięciu okna wyboru zapisuje się wartość wpisana na końcu', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, dialog, choose } = parts(page)
  await noteField.fill('Kruche')
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await saveNote.click()
  await dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*Pilne/ }).check()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await noteField.fill('Bardzo kruche')
  await choose.click()
  await expect(dialog.getByRole('radio', { name: /Zostaw moją wartość.*Bardzo kruche/ })).toBeChecked()
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await isDone(note)
  await expect(noteField).toHaveValue('Bardzo kruche')
  expect(await read(page)).toMatchObject({ note: 'Bardzo kruche' })
})

test('po odrzuceniu widać aktualną wartość, a nie starą cudzą', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, address, nameField, cityField, saveAddress, dialog } = parts(page)
  await noteField.fill('Kruche')
  await someoneWrites(page, '/note', { note: 'Pilne' })
  await saveNote.click()
  await dialog.getByRole('radio', { name: /Użyj zapisanej wartości.*Pilne/ }).check()
  await someoneWrites(page, '/note', { note: 'Już niepilne' })
  await dialog.getByRole('button', { name: 'Zapisz wybraną wartość' }).click()
  await expect(note.getByText('Odrzucono zmiany. Widzisz aktualne dane.')).toBeVisible()
  await expect(noteField).toHaveValue('Już niepilne')
  await nameField.fill('Ania B.')
  await someoneWrites(page, '/address', { name: 'Ania', city: 'Sopot' })
  await saveAddress.click()
  await expect(address.getByRole('alert')).toContainText('Miasto: Gdynia → Sopot.')
  await checkScreen(page)
  await someoneWrites(page, '/address', { name: 'Anna', city: 'Hel' })
  await address.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await dialog.getByRole('button', { name: 'Odrzuć moje zmiany' }).click()
  await expect(nameField).toHaveValue('Anna')
  await expect(cityField).toHaveValue('Hel')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('długie cudze wartości i podpowiedź pod polem niczego nie przesuwają', async ({ page }) => {
  await someoneWrites(page, '/address', { name: 'Ania', city: 'W'.repeat(40) })
  await open(page, details)
  const { address, nameField, cityField, saveAddress } = parts(page)
  await cityField.fill('')
  await expect(cityField).toHaveAccessibleDescription('Podaj miasto')
  await checkScreen(page)
  await cityField.fill('W'.repeat(40))
  await nameField.fill('Ania B.')
  await someoneWrites(page, '/address', { name: 'Ania', city: 'M'.repeat(40) })
  await saveAddress.click()
  await expect(address.getByRole('alert')).toContainText('Ktoś zmienił inne pole')
  await expect(cityField).toHaveAccessibleDescription(/^Zmienił ktoś inny: W+ → M+$/)
  await checkScreen(page)
})

test('z klawiatury: Enter dwa razy na przycisku działa raz, a fokus zostaje na miejscu', async ({ page }) => {
  await open(page, list)
  const sent = await onSave(page, (route) => route.continue())
  const parcel = row(page, 1)
  const [main, back] = [parcel.getByRole('button').first(), parcel.getByRole('button').last()]
  await main.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await isDone(parcel)
  await page.keyboard.press('Enter')
  await expect(main).toBeFocused()
  await expect(main).toHaveAccessibleName('Wysłane')
  await back.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(ship(parcel)).toBeEnabled()
  await page.keyboard.press('Enter')
  await expect(back).toBeFocused()
  await page.waitForTimeout(300)
  expect(sent.map(({ body }) => body)).toEqual([{ isSent: true }, { isSent: false }])
})

test('tekst z jednej części przeżywa zapis innej, wyjście z ekranu i odświeżenie', async ({ page }) => {
  await open(page, details)
  const { note, noteField, saveNote, address, nameField, saveAddress } = parts(page)
  await noteField.fill('Kruche')
  await nameField.fill('Ania B.')
  await saveNote.click()
  await isDone(note)
  await expect(nameField).toHaveValue('Ania B.')
  await expect(address.getByText('Masz niezapisane zmiany')).toBeVisible()
  await page.getByRole('button', { name: 'Lista' }).click()
  await expect(ship(row(page, 1))).toBeEnabled()
  await page.reload()
  await unfinished(page, 'Niezapisany tekst · 1').click()
  await expect(page.getByRole('dialog')).toContainText('Nie zapisano: „Ania B.”')
  await checkScreen(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Przejdź' }).click()
  await expect(nameField).toHaveValue('Ania B.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(unfinished(page, 'Niezapisany tekst · 1')).toHaveCount(0)
  await page.reload()
  await expect(address.getByText('Przywróciliśmy niezapisane zmiany')).toBeVisible()
  await expect(nameField).toHaveValue('Ania B.')
  await saveAddress.click()
  await isDone(address)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await read(page)).toMatchObject({ note: 'Kruche', name: 'Ania B.', version: '2.0' })
})

test('dokumentu z wiersza już nie ma: zapisu nie widać jako gotowego do ponownego kliknięcia', async ({ page }) => {
  await open(page, list)
  await onSave(page, (route) => route.fulfill({ status: 410, json: { error: 'GONE' } }))
  await ship(row(page, 1)).click()
  await expect(row(page, 1).getByText('Zapisano wysyłkę, ale tego już nie ma.')).toBeVisible()
  await expect(ship(row(page, 1))).toBeDisabled()
  expect(await drafts(page)).toEqual([])
})

test('ktoś usunął dokument z wiersza: powód widać w wierszu i nie da się kliknąć znowu', async ({ page }) => {
  await open(page, list)
  await page.route('**/api/trials/parcels/1**', (route) => route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } }))
  await ship(row(page, 1)).click()
  await expect(row(page, 1).getByRole('status')).toHaveText('Nie ma tu nic do pokazania. Ktoś mógł to usunąć albo adres jest niepełny.')
  await expect(ship(row(page, 1))).toBeDisabled()
  await expect(ship(row(page, 2))).toBeEnabled()
  expect(await drafts(page)).toEqual([])
})

test('przycisk mówi, czego brakuje, a zapis w innej części od razu go odblokowuje', async ({ page }) => {
  await page.goto('/e2e/trials/?screen=parcel&id=6')
  const { address, cityField, saveAddress } = parts(page)
  await expect(row(page, 6)).toContainText('Najpierw uzupełnij adres')
  await expect(ship(row(page, 6))).toBeDisabled()
  await checkScreen(page)
  await cityField.fill('Gdynia')
  await saveAddress.click()
  await isDone(address)
  await ship(row(page, 6)).click()
  await isDone(row(page, 6))
  await expect(undo(row(page, 6))).toBeEnabled()
})

test('co czeka w drugiej karcie, widać od razu, i znika, gdy tam zapisano', async ({ page, context }) => {
  await open(page, list)
  const second = await context.newPage()
  await open(second, details)
  const { note, noteField, saveNote } = parts(second)
  await noteField.fill('Kruche')
  await expect(unfinished(page, 'Niezapisany tekst · 1')).toBeVisible()
  await checkScreen(page)
  await saveNote.click()
  await isDone(note)
  await expect(page.getByRole('button', { name: /^Niezapisany tekst/ })).toHaveCount(0)
})
