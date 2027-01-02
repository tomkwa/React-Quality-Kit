import { locales, type Language } from './language.ts'

export type Reading<Value, Problem> = { value: Value; problem: null } | { value: null; problem: Problem }

export type NumberProblem = 'empty' | 'notANumber' | 'twoMeanings' | 'thousandsOrTooPrecise' | 'notWhole' | 'tooPrecise' | 'tooBig'

const written = /^([-−]?)(\d+|\d{1,3}(?:\s\d{3})+)(?:[.,](\d+))?$/u
const thousandsOrFraction = /^[-−]?[1-9]\d{0,2}[.,]\d{3}$/u
const mostDigits = 15
const leastTooBig = 10n ** BigInt(mostDigits)

export const isTooBig = (steps: bigint) => steps >= leastTooBig || steps <= -leastTooBig

type ThirdPlace = 'rare' | 'usual'

const refuse = <Problem>(problem: Problem) => ({ value: null, problem })

export function readDecimal(typed: string, places: number, thirdPlace: ThirdPlace): Reading<number, NumberProblem> {
  const text = typed.trim()
  if (text === '') return refuse('empty')
  const doubt = thousandsOrFraction.test(text) && doubtAt(places, thirdPlace)
  if (doubt) return refuse(doubt)
  const steps = stepsIn(text, places)
  return typeof steps === 'string' ? refuse(steps) : { value: steps, problem: null }
}

function doubtAt(places: number, thirdPlace: ThirdPlace) {
  if (places < 3) return 'thousandsOrTooPrecise'
  return thirdPlace === 'rare' && 'twoMeanings'
}

function stepsIn(text: string, places: number) {
  const [, sign, whole = '', decimals = ''] = written.exec(text) ?? []
  if (sign === undefined) return 'notANumber'
  const fraction = decimals.replace(/0+$/u, '')
  if (fraction.length > places) return places === 0 ? 'notWhole' : 'tooPrecise'
  const digits = `${whole.replace(/\s/gu, '')}${fraction.padEnd(places, '0')}`.replace(/^0+/u, '')
  if (digits.length > mostDigits) return 'tooBig'
  return sign && digits ? -Number(digits) : Number(digits)
}

const made = new Map<string, Intl.NumberFormat>()

export function numberFormat(language: Language, options: Intl.NumberFormatOptions) {
  const key = `${language} ${JSON.stringify(options)}`
  const format = made.get(key) ?? new Intl.NumberFormat(locales[language], { useGrouping: 'always', ...options })
  made.set(key, format)
  return format
}

export function typedDecimal(language: Language, steps: number, places: number, leastPlaces = 0) {
  return numberFormat(language, { useGrouping: false, minimumFractionDigits: leastPlaces, maximumFractionDigits: places }).format(steps / 10 ** places)
}

export const withOneMeaning = (text: string) => (thousandsOrFraction.test(text) ? `${text}0` : text)

export function multiplyAndRoundHalfAwayFromZero(one: number, other: number, droppedPlaces: number): number | null {
  const product = BigInt(one) * BigInt(other)
  const step = 10n ** BigInt(droppedPlaces)
  const size = product < 0n ? -product : product
  const rounded = (size * 2n + step) / (step * 2n)
  return isTooBig(rounded) ? null : Number(product < 0n ? -rounded : rounded)
}

export function sumsBy<Key>(rows: readonly (readonly [Key, number])[]) {
  const sums = new Map<Key, bigint>()
  for (const [key, steps] of rows) sums.set(key, (sums.get(key) ?? 0n) + BigInt(steps))
  if ([...sums.values()].some(isTooBig)) return null
  return [...sums].map(([key, sum]) => [key, Number(sum)] as const)
}
