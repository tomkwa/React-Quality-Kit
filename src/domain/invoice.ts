import { money } from './money'

const invoices = {
  issued: (amount: string) => `Faktura na ${amount}.`,
  waiting: (amount: string) => `Fakturę na ${amount} wystawimy za chwilę.`,
  stuck: (amount: string) => `Faktura na ${amount} wymaga pomocy obsługi.`,
}

export type Invoice = keyof typeof invoices

export const invoiceNames: Record<Invoice, string> = { issued: 'Wystawiona', waiting: 'W trakcie', stuck: 'Wymaga pomocy' }

export const invoiceText = ({ invoice, amountCents }: { invoice: Invoice; amountCents: number }) => invoices[invoice](money(amountCents))
