import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedByOthers, editNote, problemOfNote, unsavedIn } from './note.ts'

test('typing the saved text back leaves nothing to save', () => {
  const draft = editNote(null, 'stara', 'nowa')
  assert.deepEqual(draft, { seen: 'stara', text: 'nowa' })
  assert.equal(editNote(draft, 'stara', 'stara'), null)
})

test('a draft remembers the note it started from, whatever comes later', () => {
  const draft = editNote({ seen: 'stara', text: 'now' }, 'od Ani', 'nowa')
  assert.deepEqual(draft, { seen: 'stara', text: 'nowa' })
  assert.equal(changedByOthers(draft, 'od Ani'), true)
})

test('the same note, my own text or no draft is not a change of others', () => {
  const draft = { seen: 'stara', text: 'nowa' }
  assert.equal(changedByOthers(draft, 'stara'), false)
  assert.equal(changedByOthers(draft, 'nowa'), false)
  assert.equal(changedByOthers(null, 'od Ani'), false)
})

test('a text that is already saved is not unsaved, whoever saved it', () => {
  const draft = { seen: 'stara', text: 'nowa' }
  assert.equal(unsavedIn(draft, 'nowa'), null)
  assert.equal(unsavedIn(draft, 'stara'), draft)
  assert.equal(unsavedIn(draft, undefined), draft)
})

test('a character the API never takes has its own reason', () => {
  for (const text of ['a\0b', 'a\uD83D', '\uDE00b']) assert.equal(problemOfNote(text), 'Notatka ma ukryty znak, którego nie da się zapisać. Wpisz ją od nowa.')
})

test('the limit counts characters as people see them', () => {
  assert.equal(problemOfNote('😀'.repeat(500)), null)
  assert.equal(problemOfNote('ą'.repeat(502)), 'Skróć notatkę o 2 zn.')
})
