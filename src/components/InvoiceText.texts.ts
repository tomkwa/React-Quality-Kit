import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    issued: (amount: string) => `Faktura na ${amount}.`,
    waiting: (amount: string) => `Fakturę na ${amount} wystawimy za chwilę.`,
    stuck: (amount: string) => `Faktura na ${amount} wymaga pomocy obsługi.`,
  },
  en: {
    issued: (amount) => `Invoice for ${amount}.`,
    waiting: (amount) => `We will issue the invoice for ${amount} in a moment.`,
    stuck: (amount) => `The invoice for ${amount} needs help from support.`,
  },
})
