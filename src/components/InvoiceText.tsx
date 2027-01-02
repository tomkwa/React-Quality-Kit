import type { Invoice } from '@/domain/invoice'
import { moneyIn } from '@/domain/money'
import { orderMoney } from '@/domain/orderPrice'
import { useLanguage, useTexts } from '@/integrations/language'
import { texts } from './InvoiceText.texts'

export function InvoiceText({ invoice, amountCents }: { invoice: Invoice; amountCents: number }) {
  const t = useTexts(texts)
  const { money } = moneyIn(useLanguage())
  return t[invoice](money(orderMoney(amountCents)))
}
