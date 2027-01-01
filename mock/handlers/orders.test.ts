import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { maximum, parseCents } from '../../src/domain/money.ts'
import { limit, problemOfNote } from '../../src/domain/orders/note.ts'
import { longestSearch } from '../../src/domain/orders/orderFilter.ts'
import { respond } from '../plugin.ts'

const order = { orderId: 'a', amountCents: 101, discountPct: 50 }
const saved = { orderId: 'a', amountCents: 51, note: '', invoice: 'issued', version: '1.0' }

const send = (method: string, path: string, body?: unknown, session?: string, headers: object = {}) =>
  respond(method, new URL(path, 'http://mock'), body, session, { 'idempotency-key': randomUUID(), ...headers })
const note = (session: string, text: string, version: string, key: string = randomUUID()) =>
  send('PUT', '/orders/a/note', { note: text }, session, { 'if-match': `"${version}"`, 'idempotency-key': key })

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

test('the screen and the server agree on every limit', () => {
  for (const [index, text] of ['ą'.repeat(limit), 'ą'.repeat(limit + 1), '😀'.repeat(limit), '😀'.repeat(limit + 1)].entries()) {
    const session = `limit ${index}`
    send('POST', '/orders', order, session)
    assert.equal(note(session, text, '1.0')[0] === 200, problemOfNote(text) === null, `a note of ${Array.from(text).length} characters`)
  }
  for (const cents of [0, 1, maximum, maximum + 1]) {
    assert.equal(send('POST', '/orders/quote', { amountCents: cents })[0] === 200, parseCents((cents / 100).toFixed(2)) !== null, `a price of ${cents}`)
  }
  for (const length of [longestSearch, longestSearch + 1]) assert.equal(send('GET', `/orders?q=${'x'.repeat(length)}`)[0] === 200, length <= longestSearch, `a search of ${length} characters`)
})
