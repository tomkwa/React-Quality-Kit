import { useSyncExternalStore } from 'react'
import { preferredLanguage, type Language } from '@/domain/language'

const key = 'language'
const listeners = new Set<() => void>()

function readChosen() {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

let shown = preferredLanguage(readChosen(), navigator.languages)

function show(language: Language) {
  shown = language
  document.documentElement.lang = language
  for (const listener of listeners) listener()
}

export function startLanguage() {
  show(shown)
  window.addEventListener('storage', (event) => {
    const isEverythingCleared = event.key === null
    if (event.key === key || isEverythingCleared) show(preferredLanguage(event.newValue, navigator.languages))
  })
}

export function chooseLanguage(language: Language) {
  show(language)
  try {
    localStorage.setItem(key, language)
  } catch {
    return
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useLanguage = () => useSyncExternalStore(subscribe, () => shown)

export function useTexts<Texts>(texts: Record<Language, Texts>): Texts {
  return texts[useLanguage()]
}
