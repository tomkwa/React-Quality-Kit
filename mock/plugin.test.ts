import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './plugin.ts'

const order = { orderId: 'a', amountCents: 101, discountPct: 50 }

test('the fake API answers as the contract says', () => {
  assert.deepEqual(respond('POST', '/orders', order), [200, { orderId: 'a', amountCents: 51, status: 'invoiced' }])
  assert.equal(respond('POST', '/orders', { ...order, amountCents: 102 })[0], 409)
})

test('the fake API refuses what the contract refuses', () => {
  for (const wrong of [null, {}, { ...order, orderId: ' ' }, { ...order, amountCents: -500 }, { ...order, discountPct: 90 }, { ...order, extra: 1 }]) {
    assert.equal(respond('POST', '/orders', wrong)[0], 400, JSON.stringify(wrong))
  }
  assert.equal(respond('GET', '/orders', null)[0], 404)
})
