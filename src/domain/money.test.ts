import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languages } from './language.ts'
import { costOf, moneyIn, readMoney, readPrice, sumMoney } from './money.ts'

const minorIn = (text: string, currency = 'PLN') => readMoney(text, currency).value?.minor
const millionthsIn = (text: string) => readPrice(text, 'PLN').value?.millionths
const zloty = (minor: number) => ({ minor, currency: 'PLN' })
const cost = (millionths: number, thousandths: number, currency = 'PLN') => costOf({ millionths, currency }, { thousandths, unit: 'kilogram' })?.minor

test('reads what people type as an amount', () => {
  assert.equal(minorIn('45,5'), 4_550)
  assert.equal(minorIn('1 200.05'), 120_005)
  assert.equal(minorIn('0,29'), 29)
  assert.equal(minorIn('1.15'), 115)
  assert.equal(minorIn('-5'), -500)
  assert.equal(readMoney('1,234', 'PLN').problem, 'thousandsOrTooPrecise')
  assert.equal(readMoney('1,234', 'KWD').problem, 'twoMeanings')
  assert.equal(readMoney('0,001', 'PLN').problem, 'tooPrecise')
})

test('thousands stand apart in every amount, so a column of amounts reads the same', () => {
  assert.match(moneyIn('pl').money(zloty(421_346)), /^4\s213,46\szł$/)
  assert.match(moneyIn('pl').money(zloty(2_317_003)), /^23\s170,03\szł$/)
})

test('the currency decides about the places', () => {
  assert.equal(minorIn('1500', 'JPY'), 1_500)
  assert.equal(readMoney('1,5', 'JPY').problem, 'notWhole')
  assert.equal(minorIn('0,125', 'KWD'), 125)
  assert.equal(moneyIn('en').money({ minor: 1_500, currency: 'JPY' }), 'JP¥1,500')
  assert.match(moneyIn('en').money({ minor: 1_234_500, currency: 'KWD' }), /^KWD\s1,234\.500$/)
})

test('a price has more places than a sum', () => {
  assert.equal(millionthsIn('0.00138'), 1_380)
  assert.equal(millionthsIn('0,00138'), 1_380)
  assert.equal(readPrice('1.500', 'PLN').problem, 'twoMeanings')
  assert.equal(readPrice('0,0000001', 'PLN').problem, 'tooPrecise')
  assert.match(moneyIn('pl').price({ millionths: 1_380, currency: 'PLN' }), /^0,00138\szł$/)
  assert.match(moneyIn('en').price({ millionths: 1_380, currency: 'PLN' }), /^PLN\s0\.00138$/)
  assert.match(moneyIn('pl').price({ millionths: 92_000_000, currency: 'PLN' }), /^92,00\szł$/)
})

test('what is written back into a field reads as the same value', () => {
  assert.equal(moneyIn('pl').typedMoney(zloty(10_050)), '100,50')
  assert.equal(moneyIn('en').typedMoney(zloty(10_050)), '100.50')
  for (const language of languages) {
    const { typedMoney, typedPrice } = moneyIn(language)
    for (const currency of ['PLN', 'JPY', 'KWD']) {
      for (const minor of [0, 1, 1_234, -1_234, 4_550, 2_147_483_647]) assert.equal(minorIn(typedMoney({ minor, currency }), currency), minor)
    }
    for (const millionths of [1, 1_380, 1_234_000, 1_500_000, 999_999_999_999_999]) assert.equal(millionthsIn(typedPrice({ millionths, currency: 'PLN' })), millionths)
  }
})

test('a cost is rounded once, and a half goes away from zero', () => {
  assert.equal(cost(1_380, 1_000_000), 138)
  assert.equal(cost(1_005_000, 1_000), 101)
  assert.equal(cost(1_005_000, -1_000), -101)
  assert.equal(cost(1_004_999, 1_000), 100)
  assert.equal(cost(2_675_000, 1_000), 268)
  assert.equal(cost(500_000, 1_000, 'JPY'), 1)
  assert.equal(cost(100_000, 3_000), 30)
  assert.equal(cost(999_999_999_999_999, 1_000), 100_000_000_000)
})

test('a cost or a sum too big to be exact is never shown a little wrong', () => {
  assert.equal(cost(1_000_000, 9_999_999_999_999_000), 999_999_999_999_900)
  assert.equal(costOf({ millionths: 999_999_999_999_999, currency: 'PLN' }, { thousandths: 999_999_999_999_999, unit: 'kilogram' }), null)
  assert.equal(costOf({ millionths: -999_999_999_999_999, currency: 'PLN' }, { thousandths: 999_999_999_999_999, unit: 'kilogram' }), null)
  const most = zloty(999_999_999_999_999)
  assert.equal(sumMoney([most, zloty(1)]), null)
  assert.deepEqual(sumMoney([most, most, zloty(-999_999_999_999_999)]), [most])
  assert.match(moneyIn('pl').money(most), /^9\s999\s999\s999\s999,99\szł$/)
})

test('a sum of 200 lines is exact, minus included, and never mixes currencies', () => {
  assert.deepEqual(sumMoney([zloty(10), zloty(20)]), [zloty(30)])
  assert.deepEqual(sumMoney(Array.from({ length: 200 }, () => zloty(10))), [zloty(2_000)])
  assert.deepEqual(sumMoney([zloty(10), { minor: 5, currency: 'EUR' }, zloty(-30)]), [zloty(-20), { minor: 5, currency: 'EUR' }])
})

test('the same amount is written as each language writes it, in its own currency', () => {
  assert.match(moneyIn('pl').money(zloty(1_234_550)), /^12\s345,50\szł$/)
  assert.match(moneyIn('en').money(zloty(1_234_550)), /^PLN\s12,345\.50$/)
  assert.match(moneyIn('pl').money(zloty(-550)), /^[-−]5,50\szł$/)
  assert.equal(moneyIn('pl').currencySymbol('PLN'), 'zł')
  assert.equal(moneyIn('en').currencySymbol('EUR'), '€')
})
