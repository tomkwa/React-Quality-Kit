import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { limit as reasonLimit, problemOfReason } from '../../src/domain/cancellation.ts'
import { discounts } from '../../src/domain/discount.ts'
import { moneyIn } from '../../src/domain/money.ts'
import { limit, problemOfNote } from '../../src/domain/note.ts'
import { longestSearch } from '../../src/domain/orderFilter.ts'
import { maximumCents, orderMoney, readOrderPrice } from '../../src/domain/orderPrice.ts'
import { respond } from '../plugin.ts'

const order = { orderId: 'a', amountCents: 101, discountPct: 50 }
const saved = { orderId: 'a', amountCents: 51, note: '', invoice: 'issued', cancelled: null, version: '1.0' }

const send = (method: string, path: string, body?: unknown, session?: string, headers: object = {}) =>
  respond(method, new URL(path, 'http://mock'), body, session, { 'idempotency-key': randomUUID(), ...headers })
const note = (session: string, text: string, version: string, key: string = randomUUID()) =>
  send('PUT', '/orders/a/note', { note: text }, session, { 'if-match': `"${version}"`, 'idempotency-key': key })
const cancel = (session: string, orderId: string, reason: string, version = '0.0') =>
  send('PUT', `/orders/${orderId}/cancellation`, { reason }, session, { 'if-match': `"${version}"` })
const read = (session: string, path: string): any => send('GET', path, undefined, session)[1]

test('the fake API answers as the contract says', () => {
  assert.deepEqual(send('POST', '/orders', order), [200, saved])
  assert.deepEqual(send('GET', '/orders/a'), [200, saved])
  assert.deepEqual(send('POST', '/orders', order), [200, saved])
  assert.deepEqual(send('POST', '/orders', { ...order, amountCents: 102 }), [409, { error: 'ORDER_CONFLICT' }])
  assert.deepEqual(send('POST', '/orders/quote?from=list', { amountCents: 100 }), [200, { amountCents: 100 }])
  assert.deepEqual(send('GET', '/orders/nobody'), [404, { error: 'NOT_FOUND' }])
})

test('the fake API refuses what the contract refuses', () => {
  for (const wrong of [undefined, null, {}, { ...order, orderId: ' ' }, { ...order, amountCents: -500 }, { ...order, discountPct: 90 }, { ...order, extra: 1 }]) {
    assert.equal(send('POST', '/orders', wrong)[0], 400, JSON.stringify(wrong))
  }
  assert.equal(send('GET', '/boxes')[0], 404)
  assert.equal(send('GET', '/orders/%20')[0], 400)
  assert.equal(send('GET', `/orders/${'x'.repeat(129)}`)[0], 400)
})

test('two sessions never see each other', () => {
  assert.equal(send('POST', '/orders', order, 'one')[0], 200)
  assert.equal(send('POST', '/orders', { ...order, amountCents: 102 }, 'two')[0], 200)
})

test('a write needs its number, and a change also the version', () => {
  assert.equal(send('POST', '/orders', order, 'headers', { 'idempotency-key': undefined })[0], 400)
  assert.equal(send('POST', '/orders', order, 'headers', { 'idempotency-key': '7' })[0], 400)
  assert.equal(send('POST', '/orders', order, 'headers')[0], 200)
  assert.equal(send('PUT', '/orders/a/note', { note: 'x' }, 'headers')[0], 400)
  assert.equal(send('PUT', '/orders/a/note', { note: 'x' }, 'headers', { 'if-match': '1.0' })[0], 400)
})

test('a repeated save happens once and shows the document as it is now', () => {
  const key = randomUUID()
  send('POST', '/orders', order, 'repeat')
  assert.deepEqual(note('repeat', 'one', '1.0', key), [200, { ...saved, note: 'one', version: '2.0' }])
  assert.equal(note('repeat', 'two', '2.0')[0], 200)
  assert.deepEqual(note('repeat', 'one', '1.0', key), [200, { ...saved, note: 'two', version: '3.0' }])
  assert.deepEqual(note('repeat', 'other', '1.0', key), [409, { error: 'SAVE_ID_REUSED' }])
})

test('an old version and a missing document change nothing', () => {
  send('POST', '/orders', order, 'old')
  assert.equal(note('old', 'one', '1.0')[0], 200)
  assert.deepEqual(note('old', 'two', '1.0'), [412, { error: 'CHANGED' }])
  assert.deepEqual(send('GET', '/orders/a', undefined, 'old'), [200, { ...saved, note: 'one', version: '2.0' }])
  assert.deepEqual(note('nobody', 'x', '0.0'), [404, { error: 'NOT_FOUND' }])
})

test('the screen and the server agree on what they take', () => {
  const isTaken = ([status]: ReturnType<typeof send>) => status === 200
  for (const [index, text] of ['ą'.repeat(limit), 'ą'.repeat(limit + 1), '😀'.repeat(limit), '😀'.repeat(limit + 1), 'a\0b', 'a\uD83D'].entries()) {
    const session = `note ${index}`
    send('POST', '/orders', order, session)
    assert.equal(isTaken(note(session, text, '1.0')), problemOfNote(text) === null, `note ${index} of ${Array.from(text).length} characters`)
  }
  for (const [index, text] of ['', ' \n', 'x', 'ą'.repeat(reasonLimit), 'ą'.repeat(reasonLimit + 1), 'a\0b', 'a\uD83D'].entries())
    assert.equal(isTaken(cancel(`reason ${index}`, 'ZAM-0998', text)), problemOfReason(text) === null, `reason ${index} of ${Array.from(text).length} characters`)
  const take = (price: object, session: string) => [send('POST', '/orders/quote', price), send('POST', '/orders', { orderId: 'a', ...price }, session)].map(isTaken)
  for (const amountCents of [0, 1, maximumCents, maximumCents + 1]) {
    const isTyped = readOrderPrice(moneyIn('pl').typedMoney(orderMoney(amountCents))).value !== null
    assert.deepEqual(take({ amountCents }, `price ${amountCents}`), [isTyped, isTyped], `a price of ${amountCents}`)
  }
  for (const discountPct of [Math.min(...discounts) - 1, ...discounts, Math.max(...discounts) + 1]) {
    const isOffered = discounts.includes(discountPct)
    assert.deepEqual(take({ amountCents: 100, discountPct }, `discount ${discountPct}`), [isOffered, isOffered], `a discount of ${discountPct}%`)
  }
  for (const length of [longestSearch, longestSearch + 1]) assert.equal(isTaken(send('GET', `/orders?q=${'x'.repeat(length)}`)), length <= longestSearch, `a search of ${length} characters`)
})

test('a cancelled order keeps its reason, leaves the sum and is refused while its invoice needs help', () => {
  const before = read('cancel', '/orders').sumCents
  assert.equal(cancel('cancel', 'ZAM-0998', 'Bought twice')[0], 200)
  assert.deepEqual(read('cancel', '/orders/ZAM-0998').cancelled, 'Bought twice')
  assert.equal(read('cancel', '/orders').sumCents, before - read('cancel', '/orders/ZAM-0998').amountCents)
  assert.deepEqual(cancel('cancel', 'ZAM-1000', 'Bought twice'), [409, { error: 'INVOICE_STUCK' }])
})

test('the sum is the same on every page, and the history has the newest change first', () => {
  const first = read('history', '/orders?q=zam-0')
  assert.equal(read('history', `/orders?q=zam-0&after=${first.next}`).sumCents, first.sumCents)
  assert.equal(cancel('history', 'ZAM-0998', 'Bought twice')[0], 200)
  assert.deepEqual(
    read('history', '/orders/ZAM-0998/history').changes.map(({ kind, text }: { kind: string; text: string }) => [kind, text]),
    [['cancelled', 'Bought twice'], ['noted', 'Zadzwonić przed dostawą']],
  )
  assert.equal(send('GET', '/orders/nobody/history')[0], 404)
})
