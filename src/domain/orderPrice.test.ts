import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readOrderPrice } from './orderPrice.ts'

test('an order takes an amount from one grosz to the limit', () => {
  assert.equal(readOrderPrice('0,01').value, 1)
  assert.equal(readOrderPrice('21474836,47').value, 2_147_483_647)
  assert.equal(readOrderPrice('21474836,48').problem, 'tooBig')
  assert.equal(readOrderPrice('9'.repeat(40)).problem, 'tooBig')
  for (const text of ['0', '-5']) assert.equal(readOrderPrice(text).problem, 'tooLittle', text)
  assert.equal(readOrderPrice('').problem, 'empty')
  assert.equal(readOrderPrice('abc').problem, 'notANumber')
})
