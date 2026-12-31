import type { Invoice } from './invoice.ts'

export type OrderFilter = { q?: string | undefined; invoice?: Invoice | undefined }

const longest = 100
const invoices: Record<Invoice, true> = { issued: true, waiting: true, stuck: true }

const isInvoice = (value: unknown): value is Invoice => typeof value === 'string' && Object.hasOwn(invoices, value)

export function filterOf({ q, invoice }: Record<string, unknown>): OrderFilter {
  const text = typeof q === 'string' ? q.trim().slice(0, longest) : ''
  return { q: text || undefined, invoice: isInvoice(invoice) ? invoice : undefined }
}
