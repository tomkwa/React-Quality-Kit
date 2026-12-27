const format = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' })
const maximum = 2_147_483_647
const amount = /^(\d+)(?:[.,](\d{1,2}))?$/

export const money = (cents: number) => format.format(cents / 100)

export const textOfCents = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

const centsIn = (text: string) => {
  const match = amount.exec(text.replace(/\s/g, ''))
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : 0
}

export function parseCents(text: string): number | null {
  const cents = centsIn(text)
  return cents >= 1 && cents <= maximum ? cents : null
}

export function problemOfPrice(text: string) {
  if (text === '' || parseCents(text) !== null) return null
  return centsIn(text) > maximum ? `Najwyżej ${money(maximum)}.` : 'Podaj kwotę, na przykład 45,50.'
}
