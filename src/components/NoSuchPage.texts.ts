import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: { title: 'Nie ma takiej strony', toStart: 'Przejdź na początek' },
  en: { title: 'There is no such page', toStart: 'Go to the start' },
})
