import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    401: 'Wygasło logowanie. Zaloguj się w drugiej karcie i spróbuj ponownie.',
    429: 'Za dużo prób naraz. Odczekaj chwilę i spróbuj ponownie.',
  },
  en: {
    401: 'Your sign-in has expired. Use another tab to sign in, then try again.',
    429: 'Too many attempts at once. Wait a moment and try again.',
  },
})
