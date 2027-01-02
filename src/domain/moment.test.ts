import assert from 'node:assert/strict'
import { test } from 'node:test'
import { momentIn } from './moment.ts'

test('a moment is shown in the time of the computer and in the language of the screen', () => {
  const noon = new Date(2026, 11, 31, 12, 5).toISOString()
  assert.equal(momentIn('pl')(noon), '31 gru 2026, 12:05')
  assert.equal(momentIn('en')(noon), '31 Dec 2026, 12:05')
})
