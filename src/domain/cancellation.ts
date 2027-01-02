import { problemOfText } from './text.ts'

export const limit = 200

export const problemOfReason = (text: string) => (text.trim() === '' ? ({ kind: 'empty' } as const) : problemOfText(text, limit))
