import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: { pattern: 'dd.mm.rrrr' },
  en: { pattern: 'dd/mm/yyyy' },
})
