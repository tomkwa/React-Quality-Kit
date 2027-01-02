const hasUnsavable = (text: string) => text.includes('\0') || /\p{Cs}/u.test(text)

export function problemOfText(text: string, limit: number) {
  if (hasUnsavable(text)) return { kind: 'hidden' } as const
  const { length } = Array.from(text)
  return length > limit ? ({ kind: 'tooLong', over: length - limit } as const) : null
}
