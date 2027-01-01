import type { Invoice } from '@/domain/orders/invoice'
import { moneyIn } from '@/domain/money'
import { useLanguage, useTexts } from '@/integrations/language'
import { texts } from './InvoiceText.texts'

export function InvoiceText({ invoice, amountCents }: { invoice: Invoice; amountCents: number }) {
  const t = useTexts(texts)
  const { money } = moneyIn(useLanguage())
  return t[invoice](money(amountCents))
}
