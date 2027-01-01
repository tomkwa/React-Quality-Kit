import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    title: 'Wyjść z tego ekranu?',
    stay: 'Zostań',
    leave: 'Wyjdź',
    justSaved: 'Zapis właśnie się skończył. Zostań, żeby zobaczyć wynik.',
  },
  en: {
    title: 'Leave this screen?',
    stay: 'Stay',
    leave: 'Leave',
    justSaved: 'The save has just finished. Stay to see the result.',
  },
})
