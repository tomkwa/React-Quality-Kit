import { problemOfText } from './text.ts'

export type Draft = { seen: string; text: string }

export const limit = 500

export function editNote(draft: Draft | null, saved: string, text: string): Draft | null {
  return text === saved ? null : { seen: draft?.seen ?? saved, text }
}

export const unsavedIn = (draft: Draft | null | undefined, saved: string | undefined) => (draft && draft.text !== saved ? draft : null)

export const changedByOthers = (draft: Draft | null, saved: string) => draft !== null && saved !== draft.seen && saved !== draft.text

export const problemOfNote = (text: string) => problemOfText(text, limit)
