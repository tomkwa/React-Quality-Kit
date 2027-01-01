import { languageNames, languages } from '@/domain/language'
import { chooseLanguage, useLanguage, useTexts } from '@/integrations/language'
import { texts } from './LanguageSelect.texts'

export function LanguageSelect() {
  const t = useTexts(texts)
  const shown = useLanguage()
  const choose = (value: string) => {
    const language = languages.find((known) => known === value)
    if (language) chooseLanguage(language)
  }
  return (
    <select
      aria-label={t.language}
      value={shown}
      onChange={(event) => choose(event.target.value)}
      className="ml-auto h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
    >
      {languages.map((language) => (
        <option key={language} value={language} lang={language}>
          {languageNames[language]}
        </option>
      ))}
    </select>
  )
}
