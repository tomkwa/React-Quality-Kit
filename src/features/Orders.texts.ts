import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    title: 'Zamówienia',
    searching: 'Szukam…',
    search: 'Szukaj',
    searchHint: 'Numer albo słowo z notatki',
    invoice: 'Faktura',
    all: 'Wszystkie',
    invoices: { issued: 'Wystawiona', waiting: 'W trakcie', stuck: 'Wymaga pomocy' },
    noMore: 'Nie udało się wczytać dalszych zamówień.',
    notRefreshed: 'Nie udało się odświeżyć listy. Widzisz poprzednią.',
    notLoaded: 'Nie udało się wczytać zamówień.',
    none: 'Nie ma takich zamówień.',
  },
  en: {
    title: 'Orders',
    searching: 'Searching…',
    search: 'Search',
    searchHint: 'Number or a word from the note',
    invoice: 'Invoice',
    all: 'All',
    invoices: { issued: 'Issued', waiting: 'In progress', stuck: 'Needs help' },
    noMore: 'More orders could not be loaded.',
    notRefreshed: 'The list could not be refreshed. You see the previous one.',
    notLoaded: 'The orders could not be loaded.',
    none: 'There are no such orders.',
  },
})
