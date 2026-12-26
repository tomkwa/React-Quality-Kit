import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compare, edit, isNotSaved, statusOf, trim, type Draft } from './draft.ts'

const fields = { name: 'Kubek', price: '45' }
const typed = (name: string, value: string, draft: Draft | null = null, now = fields) => edit(draft, 'v1', now, name, value, 10)

const situation = {
  isSaving: false,
  isRepeated: false,
  draft: null,
  version: 'v1',
  fields,
  refusal: null,
  isSaved: false,
  isDiscarded: false,
  openedAt: 5,
}

test('only a changed field belongs to the person', () => {
  const draft = typed('price', '42')
  assert.deepEqual(draft, { version: 'v1', base: fields, mine: { price: '42' }, sent: null, at: 10 })
  assert.equal(typed('price', '45', draft), null)
})

test('a field touched after someone else changed it starts from what the person sees', () => {
  const draft = typed('name', 'Mój')
  const now = { name: 'Kubek', price: '49' }
  const next = typed('price', '50', draft, now)
  assert.ok(next)
  assert.deepEqual(compare(next, now), { own: ['name', 'price'], clashes: [], others: [] })
  assert.equal(next.version, 'v1')
})

test('a clash is the same field changed to something else', () => {
  const draft = typed('price', '42')
  assert.ok(draft)
  assert.deepEqual(compare(draft, { name: 'Ani', price: '49' }), { own: ['price'], clashes: ['price'], others: ['name'] })
  assert.deepEqual(compare(draft, { name: 'Kubek', price: '42' }), { own: [], clashes: [], others: ['price'] })
})

test('a stored field the form no longer has is left out', () => {
  assert.deepEqual(compare({ base: { ...fields, old: '1' }, mine: { old: '2' } }, fields), { own: [], clashes: [], others: [] })
})

test('a draft keeps only what still differs from the document, and a sent one stays whole', () => {
  const draft = typed('name', 'Mój', typed('price', '42'))
  assert.ok(draft)
  assert.equal(trim(draft, fields), draft)
  assert.deepEqual(trim(draft, { name: 'Kubek', price: '42' }), { ...draft, mine: { name: 'Mój' } })
  assert.equal(trim(draft, { name: 'Mój', price: '42' }), null)
  assert.equal(trim({ ...draft, mine: { old: '2' } }, fields), null)
  const sent = { ...draft, sent: { id: 'a', values: fields } }
  assert.equal(trim(sent, { name: 'Mój', price: '42' }), sent)
})

test('nothing was saved only after the answers the API promises', () => {
  const after = (repeated: boolean) => [400, 401, 403, 404, 409, 410, 412, 413, 415, 429, 500, 503].filter((status) => isNotSaved({ status, code: 'X' }, repeated))
  assert.deepEqual(after(false), [400, 401, 403, 404, 409, 412, 413, 415, 429])
  assert.deepEqual(after(true), [400, 404, 409, 412, 413, 415])
  assert.equal(isNotSaved({ status: 404, code: 'UNKNOWN' }, true), false)
  assert.equal(isNotSaved({ status: 413, code: 'UNKNOWN' }, true), true)
})

test('one status at a time, the unsure one first', () => {
  const draft = typed('price', '42')
  assert.ok(draft)
  const sent = { ...draft, sent: { id: 'a', values: fields } }
  const refusal = { status: 409, code: 'X', mine: { price: '42' } }
  assert.equal(statusOf(situation), 'clean')
  assert.equal(statusOf({ ...situation, isSaved: true }), 'saved')
  assert.equal(statusOf({ ...situation, isSaved: true, draft }), 'edited')
  assert.equal(statusOf({ ...situation, draft, openedAt: 11 }), 'restored')
  assert.equal(statusOf({ ...situation, isSaved: true, draft: sent, version: 'v2', refusal }), 'unknown')
  assert.equal(statusOf({ ...situation, draft: sent, isSaving: true }), 'saving')
  assert.equal(statusOf({ ...situation, draft: sent, isSaving: true, isRepeated: true }), 'checking')
  assert.equal(statusOf({ ...situation, draft, version: 'v2' }), 'other')
  assert.equal(statusOf({ ...situation, draft, version: 'v2', refusal: { ...refusal, status: 412 } }), 'other')
  assert.equal(statusOf({ ...situation, draft, version: 'v2', refusal, fields: { ...fields, name: 'Ani' } }), 'other')
  assert.equal(statusOf({ ...situation, draft, version: 'v2', refusal }), 'refused')
  assert.equal(statusOf({ ...situation, draft, version: 'v2', fields: { ...fields, price: '49' } }), 'clash')
  assert.equal(statusOf({ ...situation, draft, refusal }), 'refused')
  assert.equal(statusOf({ ...situation, draft: typed('price', '41'), refusal }), 'corrected')
  assert.equal(statusOf({ ...situation, draft: typed('price', '41'), refusal: { ...refusal, status: 401 } }), 'refused')
})

test('an action without fields still says that it was refused', () => {
  assert.equal(statusOf({ ...situation, fields: {}, refusal: { status: 409, code: 'X', mine: {} } }), 'refused')
})

test('a part of a screen minds only its own fields', () => {
  const draft = typed('price', '42')
  assert.ok(draft)
  const part = { ...situation, draft, version: 'v2', isPart: true }
  const refusal = { status: 409, code: 'X', mine: { price: '42' } }
  assert.equal(statusOf(part), 'edited')
  assert.equal(statusOf({ ...part, openedAt: 11 }), 'restored')
  assert.equal(statusOf({ ...part, refusal }), 'refused')
  assert.equal(statusOf({ ...part, fields: { ...fields, name: 'Ani' } }), 'other')
  assert.equal(statusOf({ ...part, fields: { ...fields, price: '49' } }), 'clash')
})

test('a refused action says when someone else has already done the same', () => {
  const refusal = { status: 412, code: 'CHANGED', mine: { done: 'yes' } }
  const action = { ...situation, isAction: true, fields: { done: 'yes' }, refusal }
  assert.equal(statusOf(action), 'taken')
  assert.equal(statusOf({ ...action, fields: { done: 'no' } }), 'refused')
  assert.equal(statusOf({ ...action, refusal: { ...refusal, status: 409 } }), 'refused')
  assert.equal(statusOf({ ...action, refusal: { ...refusal, mine: {} } }), 'refused')
  assert.equal(statusOf({ ...action, isAction: false }), 'clean')
})
