import { Select } from '@/components/ui/select'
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
    <Select
      aria-label={t.language}
      value={shown}
      onChange={(event) => choose(event.target.value)}
      className="ml-auto"
    >
      {languages.map((language) => (
        <option key={language} value={language} lang={language}>
          {languageNames[language]}
        </option>
      ))}
    </Select>
  )
}
