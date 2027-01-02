import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    title: 'Historia zmian',
    change: 'Zmiana',
    when: 'Kiedy',
    kinds: { noted: 'Zapisano notatkę', cancelled: 'Anulowano zamówienie' },
    noteRemoved: 'Usunięto notatkę',
    loading: 'Wczytuję historię…',
    notLoaded: 'Nie udało się wczytać historii.',
    notRefreshed: 'Nie udało się odświeżyć historii. Widzisz poprzednią.',
    nothingYet: 'Nikt jeszcze nie zmienił tego zamówienia.',
    willBeHere: 'Każda zapisana notatka i anulowanie pojawią się tutaj.',
  },
  en: {
    title: 'History of changes',
    change: 'Change',
    when: 'When',
    kinds: { noted: 'Note saved', cancelled: 'Order cancelled' },
    noteRemoved: 'Note removed',
    loading: 'Loading the history…',
    notLoaded: 'The history could not be loaded.',
    notRefreshed: 'The history could not be refreshed. Showing the previous one.',
    nothingYet: 'Nobody has changed this order yet.',
    willBeHere: 'Every saved note and a cancellation will appear here.',
  },
})
