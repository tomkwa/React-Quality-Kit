import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languages, locales, pluralForms, pluralIn, preferredLanguage } from './language.ts'

test('takes the chosen language, then the first one of the browser that the application knows', () => {
  assert.equal(preferredLanguage('en', ['pl-PL']), 'en')
  assert.equal(preferredLanguage(null, ['de-DE', 'en-US', 'pl']), 'en')
  assert.equal(preferredLanguage('toString', ['PL']), 'pl')
  assert.equal(preferredLanguage(null, ['de-DE']), languages[0])
  assert.equal(preferredLanguage(null, []), languages[0])
})

test('every language has all the plural forms it needs', () => {
  for (const language of languages) {
    assert.deepEqual([...pluralForms[language]].sort(), new Intl.PluralRules(locales[language]).resolvedOptions().pluralCategories.sort(), language)
  }
})

test('the word fits the number', () => {
  const pl = pluralIn('pl')
  const en = pluralIn('en')
  const signs = { one: 'znak', few: 'znaki', many: 'znaków', other: 'znaku' }
  assert.deepEqual([1, 2, 5, 12, 22].map((count) => pl(count, signs)), ['1 znak', '2 znaki', '5 znaków', '12 znaków', '22 znaki'])
  assert.deepEqual([0, 1, 2].map((count) => en(count, { one: 'character', other: 'characters' })), ['0 characters', '1 character', '2 characters'])
})
