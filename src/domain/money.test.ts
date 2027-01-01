import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languages } from './language.ts'
import { moneyIn, parseCents, problemOfPrice } from './money.ts'

test('reads what people type as a price', () => {
  assert.equal(parseCents('45,5'), 4550)
  assert.equal(parseCents('1 200.05'), 120005)
  assert.equal(parseCents('21474836,47'), 2147483647)
})

test('a price written back reads as the same price', () => {
  assert.equal(moneyIn('pl').typedMoney(10_050), '100,50')
  assert.equal(moneyIn('en').typedMoney(10_050), '100.50')
  for (const language of languages) {
    for (const cents of [1, 4_550, 2_147_483_647]) assert.equal(parseCents(moneyIn(language).typedMoney(cents)), cents)
  }
})

test('refuses what is not a payable price', () => {
  for (const text of ['', '0', '-5', '1,234', 'abc', '21474836,48']) assert.equal(parseCents(text), null, text)
})

test('a wrong amount and an amount over the limit have different reasons', () => {
  assert.equal(problemOfPrice(''), null)
  assert.equal(problemOfPrice('45,5'), null)
  assert.equal(problemOfPrice('dużo'), 'notAnAmount')
  assert.equal(problemOfPrice('0'), 'notAnAmount')
  assert.equal(problemOfPrice('30000000'), 'tooMuch')
})

test('the same amount is written as each language writes it, always in the same currency', () => {
  assert.match(moneyIn('pl').money(1_234_550), /^12\s345,50\szł$/)
  assert.match(moneyIn('en').money(1_234_550), /^PLN\s12,345\.50$/)
})
