export const languages = ['pl', 'en'] as const

export type Language = (typeof languages)[number]

export const languageNames: Record<Language, string> = { pl: 'Polski', en: 'English' }

export const locales: Record<Language, string> = { pl: 'pl-PL', en: 'en-GB' }

type First = (typeof languages)[0]

export const inLanguages = <Texts>(texts: Record<First, Texts> & Record<Exclude<Language, First>, NoInfer<Texts>>): Record<Language, Texts> => texts

const isLanguage = (value: string | null | undefined): value is Language => languages.some((language) => language === value)

export function preferredLanguage(chosen: string | null, ofBrowser: readonly string[]): Language {
  return [chosen, ...ofBrowser.map((tag) => tag.split('-')[0]?.toLowerCase())].find(isLanguage) ?? languages[0]
}

export const pluralForms = { pl: ['one', 'few', 'many', 'other'], en: ['one', 'other'] } as const satisfies Record<Language, Intl.LDMLPluralRule[]>

type Form<Spoken extends Language> = (typeof pluralForms)[Spoken][number]

export function pluralIn<Spoken extends Language>(language: Spoken) {
  const rules = new Intl.PluralRules(locales[language])
  const numbers = new Intl.NumberFormat(locales[language])
  return (count: number, forms: Record<Form<Spoken>, string>) => {
    const words = new Map<string, string>(Object.entries(forms))
    return `${numbers.format(count)} ${words.get(rules.select(count)) ?? ''}`
  }
}
