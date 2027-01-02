import { multiplyAndRoundHalfAwayFromZero, numberFormat, readDecimal, sumsBy, typedDecimal, withOneMeaning, type NumberProblem, type Reading } from './decimal.ts'
import type { Language } from './language.ts'
import { quantityPlaces, type Quantity } from './quantity.ts'

export type Money = { minor: number; currency: string }
export type Price = { millionths: number; currency: string }

const pricePlaces = 6

const placesOf = (currency: string) => numberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2

export function moneyIn(language: Language) {
  const shown = (currency: string, most: number) =>
    numberFormat(language, { style: 'currency', currency, minimumFractionDigits: placesOf(currency), maximumFractionDigits: most })
  return {
    money: ({ minor, currency }: Money) => shown(currency, placesOf(currency)).format(minor / 10 ** placesOf(currency)),
    price: ({ millionths, currency }: Price) => shown(currency, pricePlaces).format(millionths / 10 ** pricePlaces),
    typedMoney: ({ minor, currency }: Money) => withOneMeaning(typedDecimal(language, minor, placesOf(currency), placesOf(currency))),
    typedPrice: ({ millionths, currency }: Price) => withOneMeaning(typedDecimal(language, millionths, pricePlaces, placesOf(currency))),
    currencySymbol: (currency: string) => shown(currency, pricePlaces).formatToParts(0).find(({ type }) => type === 'currency')?.value ?? currency,
  }
}

export function readMoney(text: string, currency: string): Reading<Money, NumberProblem> {
  const read = readDecimal(text, placesOf(currency), 'rare')
  return read.problem === null ? { value: { minor: read.value, currency }, problem: null } : read
}

export function readPrice(text: string, currency: string): Reading<Price, NumberProblem> {
  const read = readDecimal(text, pricePlaces, 'rare')
  return read.problem === null ? { value: { millionths: read.value, currency }, problem: null } : read
}

export function costOf({ millionths, currency }: Price, { thousandths }: Quantity): Money | null {
  const minor = multiplyAndRoundHalfAwayFromZero(millionths, thousandths, pricePlaces + quantityPlaces - placesOf(currency))
  return minor === null ? null : { minor, currency }
}

export const sumMoney = (amounts: readonly Money[]): Money[] | null =>
  sumsBy(amounts.map(({ currency, minor }) => [currency, minor] as const))?.map(([currency, minor]) => ({ minor, currency })) ?? null
