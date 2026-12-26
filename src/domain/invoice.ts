import { money } from './money'

const invoices = {
  issued: (amount: string) => `Faktura na ${amount}.`,
  waiting: (amount: string) => `Fakturę na ${amount} wystawimy za chwilę.`,
  stuck: (amount: string) => `Faktura na ${amount} wymaga pomocy obsługi.`,
}

export const invoiceText = ({ invoice, amountCents }: { invoice: keyof typeof invoices; amountCents: number }) => invoices[invoice](money(amountCents))
