import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { invoiceText } from '@/domain/invoice'
import { money, parseCents, problemOfPrice, textOfCents } from '@/domain/money'
import { useNewOrder, useOrder, useQuote, type Order } from '@/queries/orders'

type Save = ReturnType<typeof useNewOrder>

const discounts = [0, 10, 20, 30, 40, 50]

const placeNew = () => ({ to: '/checkout/$orderId', params: { orderId: crypto.randomUUID() } }) as const

function stageOf(order: Order | null | undefined, save: Save) {
  if (save.isUndecided) return 'unsure'
  if (save.refusal?.status === 410) return 'gone'
  if (save.refusal?.status === 409) return 'taken'
  if (save.saved) return order === null ? 'gone' : 'placed'
  if (order === null) return 'open'
  return order ? 'found' : 'unread'
}

const knownWithoutReading = new Set(['unsure', 'gone', 'placed'])

export function Checkout({ orderId }: { orderId: string }) {
  const order = useOrder(orderId)
  const save = useNewOrder(orderId)
  const stage = stageOf(order.data, save)
  const hasForm = stage === 'open' || stage === 'unsure'
  const form = useOrderForm(save, stage === 'open')
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      {!knownWithoutReading.has(stage) && <Reading order={order} />}
      {hasForm && <OrderForm save={save} form={form} />}
      {!hasForm && stage !== 'unread' && <Result {...outcomes[stage]} order={stage === 'gone' ? null : (order.data ?? save.saved)} />}
      <LeaveGuard isUnsafe={hasForm && form.isTouched} warning={warnings[stage === 'unsure' ? 'unsure' : 'open']} />
    </main>
  )
}

function Reading({ order }: { order: ReturnType<typeof useOrder> }) {
  if (order.isPending) return <Notice tone="wait">Wczytuję…</Notice>
  return order.isError && <LoadProblem text="Nie udało się sprawdzić zamówienia." query={order} />
}

const warnings = {
  unsure: 'Nie wiemy jeszcze, czy zamówienie doszło. Pod tym adresem sprawdzisz to później.',
  open: 'Zamówienie nie jest złożone. Po wyjściu cena i rabat mogą przepaść.',
}

const outcomes = {
  placed: { title: 'Zamówienie przyjęte', text: 'Zamówienie przyjęte.', isBad: false },
  taken: { title: 'To zamówienie już było', text: 'Pod tym numerem jest już zamówienie z inną ceną. Nowej ceny nie zapisano, zacznij nowe.', isBad: true },
  found: { title: 'To zamówienie już jest', text: 'Pod tym numerem jest już zamówienie. Żeby zamówić coś innego, zacznij nowe.', isBad: false },
  gone: { title: 'Zamówienie usunięte', text: 'Zamówienie doszło, ale ktoś je potem usunął. Żeby zamówić jeszcze raz, zacznij nowe.', isBad: true },
}

function Result({ title, text, isBad, order }: { title: string; text: string; isBad: boolean; order: Order | null | undefined }) {
  const navigate = useNavigate()
  const startNew = () => {
    navigate(placeNew()).catch(reportError)
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{title}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid justify-items-start gap-6">
        <Notice tone={isBad ? 'error' : 'good'}>{order ? `${text} ${invoiceText(order)}` : text}</Notice>
        {order && (
          <Link to="/orders/$orderId" params={{ orderId: order.orderId }} className="flex min-h-11 items-center underline underline-offset-4">
            Zobacz zamówienie
          </Link>
        )}
        <Button type="button" variant="outline" size="lg" onClick={startNew}>
          Nowe zamówienie
        </Button>
      </CardContent>
    </Card>
  )
}

function useOrderForm(save: Save, canEdit: boolean) {
  const [price, setPrice] = useState(() => (save.unsaved ? textOfCents(save.unsaved.amountCents) : ''))
  const [discount, setDiscount] = useState(() => String(save.unsaved?.discountPct ?? 0))
  const amountCents = parseCents(price)
  const discountPct = Number(discount)
  const quote = useQuote({ amountCents, discountPct }, canEdit)
  const isReady = canEdit && amountCents !== null && quote.isSuccess && !quote.isFetching
  return {
    price,
    discount,
    quote,
    isLocked: !canEdit,
    isTouched: price !== '' || discountPct !== 0,
    problem: problemOfPrice(price),
    canSubmit: isReady || save.isUnknown,
    change: (set: (value: string) => void) => (event: { target: { value: string } }) => {
      save.forget()
      set(event.target.value)
    },
    setPrice,
    setDiscount,
    submit: (event: FormEvent) => {
      event.preventDefault()
      if (save.isUnknown) save.repeat()
      else if (isReady) save.save({ amountCents, discountPct, dueCents: quote.data })
    },
  }
}

function OrderForm({ save, form }: { save: Save; form: ReturnType<typeof useOrderForm> }) {
  const id = useId()
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Nowe zamówienie</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.submit} className="grid gap-6">
          <fieldset disabled={form.isLocked} className="grid gap-6 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}price`}>Cena (zł)</Label>
              <Input
                id={`${id}price`}
                value={form.price}
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={form.problem !== null}
                aria-describedby={`${id}help`}
                onChange={form.change(form.setPrice)}
              />
              <p id={`${id}help`} className={`text-sm ${form.problem ? 'text-destructive' : 'text-muted-foreground'}`}>
                {form.problem ?? 'Przed rabatem.'}
              </p>
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}discount`}>Rabat</Label>
              <select
                id={`${id}discount`}
                value={form.discount}
                onChange={form.change(form.setDiscount)}
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                {discounts.map((percent) => (
                  <option key={percent} value={percent}>
                    {percent}%
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
          <Due quote={form.quote} />
          <div className="min-h-12">
            <OrderState save={save} isWaiting={form.quote.isFetching} />
          </div>
          <div className="flex justify-end gap-3">
            {save.isUnknown && (
              <Button type="button" variant="outline" size="lg" onClick={() => save.giveUp()}>
                Porzuć próbę
              </Button>
            )}
            <Button type="submit" size="lg" disabled={!form.canSubmit} focusableWhenDisabled>
              {save.isUnknown ? 'Sprawdź i dokończ' : 'Zamów'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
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
      {quote.isError && <LoadProblem text="Nie udało się policzyć ceny." query={quote} />}
    </>
  )
}

const reasons: Record<number, string> = {
  401: 'Wygasło logowanie. Zaloguj się w drugiej karcie i spróbuj ponownie.',
  403: 'Nie masz prawa składać zamówień.',
  429: 'Za dużo prób naraz. Odczekaj chwilę i spróbuj ponownie.',
}

function OrderState({ save, isWaiting }: { save: Save; isWaiting: boolean }) {
  if (save.isSaving) return <Notice tone="wait">{save.isChecking ? 'Sprawdzam, czy zamówienie doszło…' : 'Wysyłam zamówienie…'}</Notice>
  if (save.isUnknown) return <Unknown refusal={save.refusal} />
  if (save.refusal) return <Notice tone="error">Nie zamówiono. {reasons[save.refusal.status] ?? 'Serwer odmówił. Sprawdź cenę i spróbuj ponownie.'}</Notice>
  return isWaiting && <Notice tone="wait">Czekamy na cenę do zapłaty</Notice>
}

function Unknown({ refusal }: { refusal: Save['refusal'] }) {
  const waysOut = 'Kliknij „Sprawdź i dokończ”, nie zapłacisz drugi raz. Żeby poprawić cenę, porzuć próbę.'
  return <Notice tone="warn">{['Nie wiemy, czy zamówienie doszło.', refusal && reasons[refusal.status], waysOut].filter(Boolean).join(' ')}</Notice>
}
