import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    back: 'Wróć do listy',
    title: (orderId: string) => `Zamówienie ${orderId}`,
    parts: 'Części zamówienia',
    note: 'Notatka',
    history: 'Historia zmian',
    loading: 'Wczytuję…',
    notRefreshed: 'Nie udało się odświeżyć danych. Widzisz poprzednie.',
    notLoaded: 'Nie udało się wczytać zamówienia.',
    fromList: 'Widzisz dane z listy.',
    missing: 'Nie ma takiego zamówienia.',
    whyMissing: 'Ktoś mógł je usunąć albo adres jest niepełny.',
    toList: 'Zobacz wszystkie zamówienia',
  },
  en: {
    back: 'Back to the list',
    title: (orderId) => `Order ${orderId}`,
    parts: 'Parts of the order',
    note: 'Note',
    history: 'History of changes',
    loading: 'Loading…',
    notRefreshed: 'The data could not be refreshed. Showing the previous data.',
    notLoaded: 'The order could not be loaded.',
    fromList: 'Showing the data from the list.',
    missing: 'There is no such order.',
    whyMissing: 'Somebody may have removed it, or the address is incomplete.',
    toList: 'See all orders',
  },
})
