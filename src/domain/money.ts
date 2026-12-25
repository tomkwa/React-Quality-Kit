const format = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' })
const maximum = 2_147_483_647

export const money = (cents: number) => format.format(cents / 100)

export function parseCents(text: string): number | null {
  const match = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''))
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return cents >= 1 && cents <= maximum ? cents : null
}
