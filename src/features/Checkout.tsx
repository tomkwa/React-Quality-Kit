import { Link, useNavigate } from '@tanstack/react-router'
import { SaveForm } from '@/components/SaveForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { invoiceText } from '@/domain/invoice'
import { money, parseCents } from '@/domain/money'
import { useNewOrder, useQuote, type Order } from '@/queries/orders'

const discounts = [0, 10, 20, 30, 40, 50]
const texts = {
  title: 'Nowe zamówienie',
  what: 'zamówienie',
  submit: 'Zamów',
  once: 'nie zapłacisz drugi raz',
  labels: { price: 'Cena (zł)', discount: 'Rabat' },
}

function Due({ quote }: { quote: ReturnType<typeof useQuote> }) {
  return (
    <>
      <p className="flex items-baseline justify-between text-lg">
        Do zapłaty
        <output className="text-2xl font-semibold tabular-nums" aria-label="Do zapłaty">
          {quote.data === undefined ? '—' : money(quote.data)}
        </output>
      </p>
      {quote.isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4">
          Nie udało się policzyć ceny.
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              quote.refetch().catch(reportError)
            }}
          >
            Policz ponownie
          </Button>
        </div>
      )}
    </>
  )
}

const outcomes = {
  placed: { title: 'Zamówienie przyjęte', text: 'Zamówienie przyjęte.' },
  taken: { title: 'To zamówienie już było', text: 'Pod tym numerem jest już zamówienie z inną ceną. Nowej ceny nie zapisano, zacznij nowe.' },
  found: { title: 'To zamówienie już jest', text: 'Pod tym numerem jest już zamówienie. Żeby zamówić coś innego, zacznij nowe.' },
}

function Existing({ order, form: { refusal, status }, startNew }: { order: Order; form: ReturnType<typeof useNewOrder>; startNew: () => void }) {
  const outcome = refusal?.code === 'ORDER_CONFLICT' ? 'taken' : status === 'saved' ? 'placed' : 'found'
  const { title, text } = outcomes[outcome]
  return (
    <main className="mx-auto max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>{title}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid justify-items-start gap-6">
          <p role={outcome === 'taken' ? 'alert' : 'status'}>
            {text} {invoiceText(order)}
          </p>
          <Link to="/orders/$orderId" params={{ orderId: order.orderId }} className="flex min-h-11 items-center underline underline-offset-4">
            Zobacz zamówienie
          </Link>
          <Button type="button" variant="outline" size="lg" onClick={startNew}>
            Nowe zamówienie
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}

export function Checkout({ orderId }: { orderId: string }) {
  const form = useNewOrder(orderId)
  const navigate = useNavigate()
  const { price = '', discount = '0' } = form.values ?? {}
  const amountCents = parseCents(price)
  const quote = useQuote({ amountCents, discountPct: Number(discount) })
  const isPriced = quote.isSuccess && !quote.isPlaceholderData

  const startNew = () => {
    form.discard()
    navigate({ to: '/checkout/$orderId', params: { orderId: crypto.randomUUID() } }).catch(reportError)
  }

  if (form.created) return <Existing order={form.created} form={form} startNew={startNew} />
  return (
    <SaveForm
      form={form}
      texts={texts}
      blocked={amountCents === null ? 'Podaj cenę' : !isPriced && 'Czekamy na cenę do zapłaty'}
      amount={isPriced ? money(quote.data) : undefined}
    >
      {({ field }) => (
        <>
          <div className="grid gap-6 sm:grid-cols-2">
            {field('price', (control) => <Input {...control} inputMode="decimal" autoComplete="off" />, {
              hint: 'Przed rabatem.',
              error: price !== '' && amountCents === null && 'Podaj kwotę, na przykład 45,50.',
            })}
            {field('discount', (control) => (
              <select {...control} className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm">
                {discounts.map((percent) => (
                  <option key={percent} value={percent}>
                    {percent}%
                  </option>
                ))}
              </select>
            ))}
          </div>
          <Due quote={quote} />
        </>
      )}
    </SaveForm>
  )
}
