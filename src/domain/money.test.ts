import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCents } from './money.ts'

test('reads what people type as a price', () => {
  assert.equal(parseCents('45,5'), 4550)
  assert.equal(parseCents('1 200.05'), 120005)
  assert.equal(parseCents('21474836,47'), 2147483647)
})

test('refuses what is not a payable price', () => {
  for (const text of ['', '0', '-5', '1,234', 'abc', '21474836,48']) assert.equal(parseCents(text), null, text)
})
