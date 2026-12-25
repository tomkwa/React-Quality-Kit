import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { money, parseCents } from '@/domain/money'
import { ApiError } from '@/queries/api'
import { usePlaceOrder, useQuote } from '@/queries/orders'

const discounts = [0, 10, 20, 30, 40, 50]

function PriceField({ value, valid, onChange }: { value: string; valid: boolean; onChange: (value: string) => void }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor="price">Cena (zł)</Label>
      <Input
        id="price"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={!valid}
        aria-describedby="price-hint"
      />
      <p id="price-hint" className={valid ? 'text-sm text-muted-foreground' : 'text-sm text-destructive'}>
        {valid ? 'Przed rabatem.' : 'Podaj kwotę, na przykład 45,50.'}
      </p>
    </div>
  )
}

function DiscountField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor="discount">Rabat</Label>
      <select
        id="discount"
        className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {discounts.map((percent) => (
          <option key={percent} value={percent}>
            {percent}%
          </option>
        ))}
      </select>
    </div>
  )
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

const conflicted = (error: Error | null) => error instanceof ApiError && error.code === 'ORDER_CONFLICT'

function Outcome({ order }: { order: ReturnType<typeof usePlaceOrder> }) {
  if (order.isSuccess) return <p role="status">Zamówienie przyjęte. Faktura na {money(order.data.amountCents)}.</p>
  if (!order.isError) return null
  return (
    <p role="alert">
      {conflicted(order.error)
        ? 'To zamówienie zapisano już z inną ceną. Zacznij nowe.'
        : 'Nie wiemy, czy zamówienie dotarło. Ponów, nie zapłacisz dwa razy.'}
    </p>
  )
}

export function Checkout() {
  const [orderId, setOrderId] = useState(() => crypto.randomUUID())
  const [price, setPrice] = useState('')
  const [discountPct, setDiscountPct] = useState(0)
  const amountCents = parseCents(price)
  const quote = useQuote({ amountCents, discountPct })
  const order = usePlaceOrder()

  const restart = () => {
    setOrderId(crypto.randomUUID())
    setPrice('')
    setDiscountPct(0)
    order.reset()
  }

  return (
    <main className="mx-auto max-w-xl p-8">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Nowe zamówienie</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-6"
            onSubmit={(event) => {
              event.preventDefault()
              if (amountCents !== null) order.mutate({ orderId, amountCents, discountPct })
            }}
          >
            <fieldset disabled={!order.isIdle} className="grid gap-6 sm:grid-cols-2">
              <PriceField value={price} valid={price === '' || amountCents !== null} onChange={setPrice} />
              <DiscountField value={discountPct} onChange={setDiscountPct} />
            </fieldset>
            <Due quote={quote} />
            <Outcome order={order} />
            {!order.isSuccess && !conflicted(order.error) && (
              <Button type="submit" disabled={!quote.isSuccess || quote.isPlaceholderData || order.isPending}>
                {order.isError ? 'Ponów' : 'Zamów'}
              </Button>
            )}
            {(order.isSuccess || order.isError) && (
              <Button type="button" variant="outline" onClick={restart}>
                Nowe zamówienie
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
