import type { NumberProblem, Reading } from './decimal.ts'
import { readMoney, type Money } from './money.ts'

export const orderCurrency = 'PLN'
export const maximumCents = 2_147_483_647

export const orderMoney = (cents: number): Money => ({ minor: cents, currency: orderCurrency })

export function readOrderPrice(text: string): Reading<number, NumberProblem | 'tooLittle'> {
  const { value, problem } = readMoney(text, orderCurrency)
  if (problem !== null) return { value: null, problem }
  if (value.minor < 1) return { value: null, problem: 'tooLittle' }
  return value.minor > maximumCents ? { value: null, problem: 'tooBig' } : { value: value.minor, problem: null }
}
