import { locales, type Language } from './language.ts'

export const momentIn = (language: Language) => {
  const format = new Intl.DateTimeFormat(locales[language], { dateStyle: 'medium', timeStyle: 'short' })
  return (moment: string) => format.format(new Date(moment))
}
