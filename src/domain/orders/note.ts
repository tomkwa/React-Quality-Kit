export type Draft = { seen: string; text: string }

export const limit = 500

export function editNote(draft: Draft | null, saved: string, text: string): Draft | null {
  return text === saved ? null : { seen: draft?.seen ?? saved, text }
}

export const unsavedIn = (draft: Draft | null | undefined, saved: string | undefined) => (draft && draft.text !== saved ? draft : null)

export const changedByOthers = (draft: Draft | null, saved: string) => draft !== null && saved !== draft.seen && saved !== draft.text

const hasUnsavable = (text: string) => text.includes('\0') || /\p{Cs}/u.test(text)

export function problemOfNote(text: string) {
  if (hasUnsavable(text)) return { kind: 'hidden' } as const
  const { length } = Array.from(text)
  return length > limit ? ({ kind: 'tooLong', over: length - limit } as const) : null
}
