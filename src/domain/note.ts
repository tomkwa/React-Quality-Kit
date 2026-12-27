export type Draft = { seen: string; text: string }

const limit = 500

export function editNote(draft: Draft | null, saved: string, text: string): Draft | null {
  return text === saved ? null : { seen: draft?.seen ?? saved, text }
}

export const unsavedIn = (draft: Draft | null, saved: string | undefined) => (draft?.text === saved ? null : draft)

export const changedByOthers = (draft: Draft | null, saved: string) => draft !== null && saved !== draft.seen && saved !== draft.text

export function problemOfNote(text: string) {
  const { length } = Array.from(text)
  return length > limit ? `Skróć notatkę o ${length - limit} zn.` : null
}
