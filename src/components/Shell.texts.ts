import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: { menu: 'Menu', orders: 'Zamówienia', newOrder: 'Nowe zamówienie' },
  en: { menu: 'Menu', orders: 'Orders', newOrder: 'New order' },
})
