import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './plugin.ts'

const send = (method: string, path: string, body: unknown, session?: string) => respond(method, new URL(path, 'http://mock'), body, session)

const order = { orderId: 'a', amountCents: 101, discountPct: 50 }

test('the fake API answers as the contract says', () => {
  assert.deepEqual(send('POST', '/orders', order), [200, { orderId: 'a', amountCents: 51, status: 'invoiced' }])
  assert.equal(send('POST', '/orders', { ...order, amountCents: 102 })[0], 409)
  assert.equal(send('POST', '/orders/quote?from=list', { amountCents: 100 })[0], 200)
})

test('the fake API refuses what the contract refuses', () => {
  for (const wrong of [null, {}, { ...order, orderId: ' ' }, { ...order, amountCents: -500 }, { ...order, discountPct: 90 }, { ...order, extra: 1 }]) {
    assert.equal(send('POST', '/orders', wrong)[0], 400, JSON.stringify(wrong))
  }
  assert.equal(send('GET', '/orders', null)[0], 404)
})

test('two sessions never see each other', () => {
  assert.equal(send('POST', '/orders', order, 'one')[0], 200)
  assert.equal(send('POST', '/orders', { ...order, amountCents: 102 }, 'two')[0], 200)
})
