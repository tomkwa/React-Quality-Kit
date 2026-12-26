import { useEffect, useSyncExternalStore } from 'react'
import type { Draft, Values } from '@/domain/draft'

const root = 'draft:'
const week = 7 * 24 * 60 * 60 * 1000
const listeners = new Set<() => void>()
const onlyHere = new Map<string, string>()
const onScreen = new Map<symbol, string>()
const screenListeners = new Set<() => void>()
let mine = `${root}:`

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isValues = (value: unknown): value is Values => isRecord(value) && Object.values(value).every((text) => typeof text === 'string')
const isSent = (value: unknown): value is Draft['sent'] => value === null || (isRecord(value) && typeof value.id === 'string' && isValues(value.values))
const isDraft = (value: unknown): value is Draft =>
  isRecord(value) &&
  (value.version === null || typeof value.version === 'string') &&
  typeof value.at === 'number' &&
  isValues(value.base) &&
  isValues(value.mine) &&
  isSent(value.sent)

function parse(text: string | null) {
  try {
    const value: unknown = JSON.parse(text ?? 'null')
    return isDraft(value) && value.at > Date.now() - week ? value : null
  } catch {
    return null
  }
}

function read(name: string) {
  try {
    return onlyHere.get(mine + name) ?? localStorage.getItem(mine + name)
  } catch {
    return null
  }
}

function announce() {
  for (const listener of listeners) listener()
}

export const readDraft = (name: string) => parse(read(name))

function storedKeys() {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(root))
  } catch {
    return []
  }
}

function sweep() {
  for (const key of storedKeys()) if (!key.startsWith(mine) || !parse(localStorage.getItem(key))) localStorage.removeItem(key)
}

function store(key: string, text: string) {
  try {
    localStorage.setItem(key, text)
  } catch {
    localStorage.removeItem(key)
    sweep()
    localStorage.setItem(key, text)
  }
}

export function writeDraft(name: string, draft: Draft | null) {
  const key = mine + name
  onlyHere.delete(key)
  try {
    if (draft) store(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
  } catch {
    if (draft) onlyHere.set(key, JSON.stringify(draft))
  }
  announce()
}

export const isOnlyHere = (name: string) => onlyHere.has(mine + name)

window.addEventListener('beforeunload', (event) => {
  if (onlyHere.size > 0) event.preventDefault()
})

const wakes = ['storage', 'pageshow', 'focus']

function subscribe(listener: () => void) {
  listeners.add(listener)
  for (const event of wakes) window.addEventListener(event, listener)
  return () => {
    listeners.delete(listener)
    for (const event of wakes) window.removeEventListener(event, listener)
  }
}

export function useDraft(name: string, trim: (draft: Draft) => Draft | null) {
  const text = useSyncExternalStore(subscribe, () => read(name))
  const stored = parse(text)
  const draft = stored && trim(stored)
  const isOutdated = draft !== stored
  useEffect(() => {
    if (isOutdated && read(name) === text) writeDraft(name, draft)
  }, [draft, isOutdated, name, text])
  useEffect(() => {
    const place = Symbol(name)
    onScreen.set(place, name)
    for (const listener of screenListeners) listener()
    return () => {
      onScreen.delete(place)
      for (const listener of screenListeners) listener()
    }
  }, [name])
  return draft
}

export const allDrafts = () =>
  [...onlyHere.keys(), ...storedKeys()].flatMap((key) => {
    const name = key.slice(mine.length)
    const draft = key.startsWith(mine) && readDraft(name)
    return draft ? [{ name, draft }] : []
  })

function hiddenDrafts() {
  const seen = new Set(onScreen.values())
  const hidden = allDrafts().filter(({ name }) => !seen.has(name))
  const lines = hidden.map(({ name, draft: { sent, mine } }) => [sent ? 'sent' : 'text', name, Object.values(mine).join(', ').replaceAll(/\s+/g, ' ')].join('\t'))
  return lines.sort().join('\n')
}

function subscribeToScreen(listener: () => void) {
  const stop = subscribe(listener)
  screenListeners.add(listener)
  return () => {
    stop()
    screenListeners.delete(listener)
  }
}

export function useHiddenDrafts() {
  const hidden = useSyncExternalStore(subscribeToScreen, hiddenDrafts)
  return hidden.split('\n').flatMap((line) => {
    const [kind, name, text = ''] = line.split('\t')
    return name ? [{ isSent: kind === 'sent', name, text }] : []
  })
}

export function openDrafts(person: string) {
  mine = `${root}${encodeURIComponent(person)}:`
  onlyHere.clear()
  sweep()
  announce()
}
