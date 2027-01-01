import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: { loading: 'Wczytuję…', notOpened: 'Nie udało się otworzyć tego ekranu.', reload: 'Wczytaj stronę ponownie' },
  en: { loading: 'Loading…', notOpened: 'This screen could not be opened.', reload: 'Reload the page' },
})
