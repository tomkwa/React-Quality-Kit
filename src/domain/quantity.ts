import { isTooBig, numberFormat, readDecimal, sumsBy, typedDecimal, type NumberProblem, type Reading } from './decimal.ts'
import type { Language } from './language.ts'

type Places = 0 | 1 | 2 | 3

export const units = {
  piece: { places: 0, symbol: { pl: 'szt.', en: 'pcs' } },
  kilogram: { places: 3, symbol: { pl: 'kg', en: 'kg' } },
  metre: { places: 2, symbol: { pl: 'm', en: 'm' } },
} as const satisfies Record<string, { places: Places; symbol: Record<Language, string> }>

export type Unit = keyof typeof units
export type Quantity = { thousandths: number; unit: Unit }

export const quantityPlaces = 3

export function readQuantity(text: string, unit: Unit): Reading<Quantity, NumberProblem> {
  const { places } = units[unit]
  const read = readDecimal(text, places, 'usual')
  if (read.problem !== null) return read
  const thousandths = read.value * 10 ** (quantityPlaces - places)
  return isTooBig(BigInt(thousandths)) ? { value: null, problem: 'tooBig' } : { value: { thousandths, unit }, problem: null }
}

export const quantityIn = (language: Language) => ({
  quantity: ({ thousandths, unit }: Quantity) =>
    `${numberFormat(language, { maximumFractionDigits: quantityPlaces }).format(thousandths / 10 ** quantityPlaces)}\u00a0${units[unit].symbol[language]}`,
  typedQuantity: ({ thousandths }: Quantity) => typedDecimal(language, thousandths, quantityPlaces),
  unitSymbol: (unit: Unit) => units[unit].symbol[language],
})

export const sumQuantities = (quantities: readonly Quantity[]): Quantity[] | null =>
  sumsBy(quantities.map(({ unit, thousandths }) => [unit, thousandths] as const))?.map(([unit, thousandths]) => ({ thousandths, unit })) ?? null
