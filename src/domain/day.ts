import type { Reading } from './decimal.ts'
import { locales, type Language } from './language.ts'

export type Day = `${number}-${number}-${number}`

const oneDay = 86_400_000
const iso = /^[1-9]\d{3}-\d{2}-\d{2}$/u
const dayFirst = /^(?:(\d{1,2})[\s./-]+(\d{1,2})[\s./-]+(\d{4})|(\d{2})(\d{2})(\d{4}))$/u

const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`)
const isoOf = (moment: number) => (Number.isFinite(moment) ? new Date(moment).toISOString().slice(0, 10) : '')

const isDay = (value: unknown): value is Day => typeof value === 'string' && iso.test(value) && isoOf(startOf(value)) === value

export const dayOf = (value: unknown): Day | null => (isDay(value) ? value : null)

export function readDay(typed: string): Reading<Day, 'empty' | 'notADay'> {
  const text = typed.trim()
  if (text === '') return { value: null, problem: 'empty' }
  const [day = '', month = '', year] = dayFirst.exec(text)?.slice(1).filter(Boolean) ?? []
  const value = dayOf(year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : text)
  return value ? { value, problem: null } : { value: null, problem: 'notADay' }
}

export function dayAt(moment: Date, zone?: string): Day {
  const parts = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', ...(zone && { timeZone: zone }) }).formatToParts(moment)
  const [year, month, day] = (['year', 'month', 'day'] as const).map((name) => parts.find(({ type }) => type === name)?.value)
  return certain(`${year}-${month}-${day}`)
}

function certain(text: string): Day {
  if (isDay(text)) return text
  throw new RangeError(`Not a day: ${text}`)
}

export const addDays = (day: Day, count: number): Day => certain(isoOf(startOf(day) + count * oneDay))

export const daysBetween = (from: Day, to: Day) => (startOf(to) - startOf(from)) / oneDay

export const compareDays = (one: Day, other: Day) => daysBetween(other, one)

function formatsOf(language: Language) {
  const format = (options: Intl.DateTimeFormatOptions) => {
    const written = new Intl.DateTimeFormat(locales[language], { timeZone: 'UTC', ...options })
    return (day: Day) => written.format(startOf(day))
  }
  const words = new Intl.RelativeTimeFormat(locales[language], { numeric: 'auto' })
  return {
    day: format({ day: 'numeric', month: 'short' }),
    dayAndYear: format({ day: 'numeric', month: 'short', year: 'numeric' }),
    typedDay: format({ day: '2-digit', month: '2-digit', year: 'numeric' }),
    distance: (from: Day, to: Day) => words.format(daysBetween(from, to), 'day'),
  }
}

const made = new Map<Language, ReturnType<typeof formatsOf>>()

export function dayIn(language: Language) {
  const formats = made.get(language) ?? formatsOf(language)
  made.set(language, formats)
  return formats
}
