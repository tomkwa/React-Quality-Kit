import { locales, type Language } from './language.ts'

export const maximum = 2_147_483_647
const amount = /^(\d+)(?:[.,](\d{1,2}))?$/

function formatsOf(language: Language) {
  const shown = new Intl.NumberFormat(locales[language], { style: 'currency', currency: 'PLN' })
  const typed = new Intl.NumberFormat(locales[language], { useGrouping: false, minimumFractionDigits: 2 })
  return {
    money: (cents: number) => shown.format(cents / 100),
    typedMoney: (cents: number) => typed.format(cents / 100),
  }
}

const made = new Map<Language, ReturnType<typeof formatsOf>>()

export function moneyIn(language: Language) {
  const formats = made.get(language) ?? formatsOf(language)
  made.set(language, formats)
  return formats
}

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
  return centsIn(text) > maximum ? ('tooMuch' as const) : ('notAnAmount' as const)
}
