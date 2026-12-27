import assert from 'node:assert/strict'
import { test } from 'node:test'
import { problemOfPrice, parseCents } from './money.ts'

test('reads what people type as a price', () => {
  assert.equal(parseCents('45,5'), 4550)
  assert.equal(parseCents('1 200.05'), 120005)
  assert.equal(parseCents('21474836,47'), 2147483647)
})

test('refuses what is not a payable price', () => {
  for (const text of ['', '0', '-5', '1,234', 'abc', '21474836,48']) assert.equal(parseCents(text), null, text)
})

test('a wrong amount and an amount over the limit have different reasons', () => {
  assert.equal(problemOfPrice(''), null)
  assert.equal(problemOfPrice('45,5'), null)
  assert.equal(problemOfPrice('dużo'), 'Podaj kwotę, na przykład 45,50.')
  assert.equal(problemOfPrice('0'), 'Podaj kwotę, na przykład 45,50.')
  assert.match(problemOfPrice('30000000') ?? '', /^Najwyżej 21\s474\s836,47\szł\.$/)
})
