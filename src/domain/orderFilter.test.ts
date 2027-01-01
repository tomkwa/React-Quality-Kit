import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterOf } from './orderFilter.ts'

test('reads the filter from the address and drops nonsense', () => {
  assert.deepEqual(filterOf({ q: ' 1001 ', invoice: 'stuck' }), { q: '1001', invoice: 'stuck' })
  for (const wrong of [{}, { q: '   ', invoice: 'toString' }, { q: 7, invoice: ['stuck'], page: '3' }]) {
    assert.deepEqual(filterOf(wrong), { q: undefined, invoice: undefined })
  }
  assert.equal(filterOf({ q: `${'x'.repeat(100)}y` }).q, 'x'.repeat(100))
})
