import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, compareDays, dayAt, dayIn, dayOf, daysBetween, readDay } from './day.ts'
import { languages } from './language.ts'

test('only a day of the calendar is a day', () => {
  assert.equal(dayOf('2027-01-31'), '2027-01-31')
  assert.equal(dayOf('2028-02-29'), '2028-02-29')
  for (const value of ['2027-02-29', '2027-02-30', '2027-13-01', '2027-00-10', '2027-1-31', '0027-01-31', '2027-01-31T00:00:00Z', ' 2027-01-31', '', null, 20270131, new Date()]) {
    assert.equal(dayOf(value), null, String(value))
  }
})

test('a typed day reads the same in every language, the day always first', () => {
  for (const text of ['31.01.2027', '31/01/2027', '31-1-2027', '31 1 2027', '31. 1. 2027', '2027-01-31', ' 31.1.2027 ', '31012027']) assert.equal(readDay(text).value, '2027-01-31', text)
  assert.equal(readDay('01/02/2027').value, '2027-02-01')
  for (const text of ['01/31/2027', '30.02.2027', '31.01.27', '31.01', 'jutro', '2027-31-01', '0.1.2027', '31.01.0027', '20270131', '3112027']) assert.equal(readDay(text).problem, 'notADay', text)
  assert.equal(readDay(' ').problem, 'empty')
})

test('today depends on the zone of the person', () => {
  const moment = new Date('2027-01-31T23:30:00Z')
  assert.equal(dayAt(moment, 'Europe/Warsaw'), '2027-02-01')
  assert.equal(dayAt(moment, 'UTC'), '2027-01-31')
  assert.equal(dayAt(moment, 'America/New_York'), '2027-01-31')
  assert.equal(dayAt(new Date('2027-01-31T10:30:00Z'), 'Pacific/Kiritimati'), '2027-02-01')
  assert.equal(dayAt(new Date('2027-01-31T10:30:00Z'), 'Pacific/Pago_Pago'), '2027-01-30')
  assert.equal(dayAt(new Date('2027-01-31T22:59:59Z'), 'Europe/Warsaw'), '2027-01-31')
  assert.throws(() => dayAt(new Date(Number.NaN), 'UTC'), RangeError)
})

test('days are counted in days, also when the clocks change', () => {
  assert.equal(addDays('2027-01-31', 1), '2027-02-01')
  assert.equal(addDays('2027-03-27', 2), '2027-03-29')
  assert.equal(addDays('2028-03-01', -1), '2028-02-29')
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2)
  assert.equal(daysBetween('2027-10-30', '2027-11-01'), 2)
  assert.equal(daysBetween('2027-02-01', '2027-01-31'), -1)
  assert.throws(() => addDays('9999-12-31', 1), RangeError)
  assert.deepEqual([...(['2027-02-01', '2026-12-31', '2027-01-31'] as const)].sort(compareDays), ['2026-12-31', '2027-01-31', '2027-02-01'])
})

test('each language writes a day its own way', () => {
  const [pl, en] = [dayIn('pl'), dayIn('en')]
  assert.deepEqual([pl.day('2027-01-31'), pl.dayAndYear('2027-01-31'), pl.typedDay('2027-01-31')], ['31 sty', '31 sty 2027', '31.01.2027'])
  assert.deepEqual([en.day('2027-01-31'), en.dayAndYear('2027-01-31'), en.typedDay('2027-01-31')], ['31 Jan', '31 Jan 2027', '31/01/2027'])
  for (const language of languages) assert.equal(readDay(dayIn(language).typedDay('2027-02-01')).value, '2027-02-01')
})

test('the distance is told in words', () => {
  const far = (language: 'pl' | 'en', count: number) => dayIn(language).distance('2027-01-31', addDays('2027-01-31', count))
  assert.deepEqual([-1, 0, 1, 7, 22].map((count) => far('pl', count)), ['wczoraj', 'dzisiaj', 'jutro', 'za 7 dni', 'za 22 dni'])
  assert.deepEqual([-7, 0, 1, 7].map((count) => far('en', count)), ['7 days ago', 'today', 'tomorrow', 'in 7 days'])
})
