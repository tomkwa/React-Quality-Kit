import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayAndTime } from './time.ts'

test('says today, yesterday or the date', () => {
  const now = new Date(2026, 2, 30, 0, 10).getTime()
  assert.equal(dayAndTime(new Date(2026, 2, 30, 0, 5).getTime(), now), 'dzisiaj, 00:05')
  assert.equal(dayAndTime(new Date(2026, 2, 29, 23, 59).getTime(), now), 'wczoraj, 23:59')
  assert.equal(dayAndTime(new Date(2026, 2, 24, 16, 40).getTime(), now), '24 marca, 16:40')
})
