import type { TagTone } from '@/components/ui/tag'
import type { Invoice } from '@/domain/invoice'
import { inLanguages, type Language } from '@/domain/language'

export const invoiceStates: Record<Invoice, { tone: TagTone; name: Record<Language, string> }> = {
  issued: { tone: 'good', name: inLanguages({ pl: 'Wystawiona', en: 'Issued' }) },
  waiting: { tone: 'info', name: inLanguages({ pl: 'W trakcie', en: 'In progress' }) },
  stuck: { tone: 'warn', name: inLanguages({ pl: 'Wymaga pomocy', en: 'Needs help' }) },
}
