import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languages } from './language.ts'
import { quantityIn, readQuantity, sumQuantities, units, type Unit } from './quantity.ts'

const kilograms = (thousandths: number) => ({ thousandths, unit: 'kilogram' as const })
const thousandthsIn = (text: string, unit: Unit = 'kilogram') => readQuantity(text, unit).value?.thousandths
const problemIn = (text: string, unit: Unit = 'kilogram') => readQuantity(text, unit).problem

test('a comma and a dot read the same', () => {
  for (const text of ['12,5', '12.5', ' 12,50 ', '12,5000', '12,500000']) assert.equal(thousandthsIn(text), 12_500, text)
  assert.equal(thousandthsIn('0,125'), 125)
  assert.equal(thousandthsIn('1 200,05'), 1_200_050)
  assert.equal(thousandthsIn('1\u00a0200.050'), 1_200_050)
  assert.equal(thousandthsIn('1500.125'), 1_500_125)
  assert.equal(thousandthsIn('-0,5'), -500)
  assert.equal(thousandthsIn('−0,5'), -500)
  assert.ok(Object.is(thousandthsIn('-0'), 0))
})

test('three places are usual for kilograms, and where they are not, what could be thousands is refused', () => {
  for (const text of ['46,255', '46.255']) assert.equal(thousandthsIn(text), 46_255, text)
  for (const unit of ['piece', 'metre'] as const) {
    for (const text of ['1.500', '1,500', '-1.500', '999,000']) assert.equal(problemIn(text, unit), 'thousandsOrTooPrecise', `${text} ${unit}`)
  }
  assert.equal(thousandthsIn('1500'), 1_500_000)
  assert.equal(thousandthsIn('1,5000'), 1_500)
})

test('every other nonsense has its reason', () => {
  assert.equal(problemIn(''), 'empty')
  assert.equal(problemIn('  '), 'empty')
  for (const text of ['abc', '1,2,3', '1.234.567', '1 2', '12 34', ',5', '5,', '1e3', '--1', 'Infinity', '0x10', '٣']) assert.equal(problemIn(text), 'notANumber', text)
  assert.equal(problemIn('0,0001'), 'tooPrecise')
  assert.equal(problemIn('1,234', 'metre'), 'thousandsOrTooPrecise')
  assert.equal(problemIn('0,125', 'metre'), 'tooPrecise')
  assert.equal(problemIn('9'.repeat(13)), 'tooBig')
  assert.equal(problemIn('100000000000001', 'piece'), 'tooBig')
  assert.equal(problemIn('9999999999999', 'metre'), 'tooBig')
})

test('there is no half of a piece', () => {
  assert.equal(problemIn('0,5', 'piece'), 'notWhole')
  assert.equal(thousandthsIn('2,0', 'piece'), 2_000)
  assert.equal(thousandthsIn('3', 'piece'), 3_000)
})

test('each language writes a quantity its own way', () => {
  assert.equal(quantityIn('pl').quantity(kilograms(1_234_500)), '1\u00a0234,5\u00a0kg')
  assert.equal(quantityIn('en').quantity(kilograms(1_234_500)), '1,234.5\u00a0kg')
  assert.equal(quantityIn('pl').quantity({ thousandths: 3_000, unit: 'piece' }), '3\u00a0szt.')
  assert.equal(quantityIn('en').quantity({ thousandths: -3_000, unit: 'piece' }), '-3\u00a0pcs')
})

test('a quantity written back into a field reads as the same quantity', () => {
  for (const language of languages) {
    for (const thousandths of [0, 1, 500, 1_234, -1_234, 1_500, 1_500_000, 1_234_567, 999_999_999_999_999]) {
      const text = quantityIn(language).typedQuantity(kilograms(thousandths))
      assert.equal(thousandthsIn(text), thousandths, text)
    }
  }
})

test('adding has no surprises and never mixes units', () => {
  assert.deepEqual(sumQuantities([kilograms(100), kilograms(200)]), [kilograms(300)])
  assert.deepEqual(sumQuantities(Array.from({ length: 200 }, () => kilograms(100))), [kilograms(20_000)])
  assert.deepEqual(sumQuantities([kilograms(100), { thousandths: 1_000, unit: 'piece' }, kilograms(-300)]), [kilograms(-200), { thousandths: 1_000, unit: 'piece' }])
  assert.deepEqual(sumQuantities([]), [])
})

test('every unit has a symbol in every language', () => {
  for (const { symbol } of Object.values(units)) for (const language of languages) assert.match(symbol[language], /\S/)
})
