import assert from 'node:assert/strict'
import { test } from 'node:test'
import { momentIn } from './moment.ts'

test('a moment is shown in the time of the computer and in the language of the screen', () => {
  process.env.TZ = 'Asia/Tokyo'
  const lateInLondon = '2026-12-31T23:05:00Z'
  assert.equal(momentIn('pl')(lateInLondon), '1 sty 2027, 08:05')
  assert.equal(momentIn('en')(lateInLondon), '1 Jan 2027, 08:05')
})
