import { Tag } from '@/components/ui/tag'
import type { Invoice } from '@/domain/invoice'
import { useLanguage } from '@/integrations/language'
import { invoiceStates } from './InvoiceTag.texts'

export function InvoiceTag({ invoice }: { invoice: Invoice }) {
  const { tone, name } = invoiceStates[invoice]
  return <Tag tone={tone}>{name[useLanguage()]}</Tag>
}
