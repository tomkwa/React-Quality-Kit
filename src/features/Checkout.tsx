import { useId, useState, type FormEvent, type ReactNode } from 'react'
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
  if (save.isSaving || save.isUnknown) return 'unsure'
  if (save.refusal?.status === 410) return 'gone'
  if (order === null) return 'open'
  return order ? 'existing' : 'unread'
}

export function Checkout({ orderId }: { orderId: string }) {
  const order = useOrder(orderId)
  const save = useNewOrder(orderId)
  const stage = stageOf(order.data, save)
  const isOpen = stage === 'open' || stage === 'unsure'
  const form = useOrderForm(save, stage === 'open')
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      {stage !== 'unsure' && <Reading order={order} />}
      {stage === 'gone' && <Result {...outcomes.gone} />}
      {stage === 'existing' && order.data && <Existing order={order.data} save={save} />}
      {isOpen && <OrderForm save={save} form={form} />}
      <LeaveGuard isUnsafe={isOpen && form.isTouched} warning={warnings[stage === 'unsure' ? 'unsure' : 'open']} />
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

function Existing({ order, save }: { order: Order; save: Save }) {
  const { title, text, isBad } = outcomes[save.refusal?.status === 409 ? 'taken' : save.saved ? 'placed' : 'found']
  return (
    <Result title={title} text={`${text} ${invoiceText(order)}`} isBad={isBad}>
      <Link to="/orders/$orderId" params={{ orderId: order.orderId }} className="flex min-h-11 items-center underline underline-offset-4">
        Zobacz zamówienie
      </Link>
    </Result>
  )
}

function Result({ title, text, isBad, children }: { title: string; text: string; isBad: boolean; children?: ReactNode }) {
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
        <Notice tone={isBad ? 'error' : 'good'}>{text}</Notice>
        {children}
        <Button type="button" variant="outline" size="lg" onClick={startNew}>
          Nowe zamówienie
        </Button>
      </CardContent>
    </Card>
  )
}

function useOrderForm(save: Save, isOpen: boolean) {
  const [price, setPrice] = useState(() => (save.unsaved ? textOfCents(save.unsaved.amountCents) : ''))
  const [discount, setDiscount] = useState(() => String(save.unsaved?.discountPct ?? 0))
  const amountCents = parseCents(price)
  const discountPct = Number(discount)
  const quote = useQuote({ amountCents, discountPct }, isOpen)
  const isReady = isOpen && amountCents !== null && quote.isSuccess && !quote.isFetching
  return {
    price,
    discount,
    quote,
    isLocked: !isOpen,
    isTouched: price !== '' || discountPct !== 0,
    problem: problemOfPrice(price),
    canSubmit: isReady || save.isUnknown,
    change: (set: (value: string) => void) => (event: { target: { value: string } }) => {
      save.reset()
      set(event.target.value)
    },
    setPrice,
    setDiscount,
    submit: (event: FormEvent) => {
      event.preventDefault()
      const finish = () => undefined
      if (save.isUnknown) save.repeat(finish)
      else if (isReady) save.save({ amountCents, discountPct }, finish)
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
          <Button type="submit" size="lg" disabled={!form.canSubmit} focusableWhenDisabled className="justify-self-end">
            {save.isUnknown ? 'Sprawdź i dokończ' : 'Zamów'}
          </Button>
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
  401: 'Wygasło logowanie. Zaloguj się w drugiej karcie i zamów ponownie.',
  403: 'Nie masz prawa składać zamówień.',
  409: 'Pod tym numerem jest już inne zamówienie.',
}

function OrderState({ save, isWaiting }: { save: Save; isWaiting: boolean }) {
  if (save.isSaving) return <Notice tone="wait">Wysyłam zamówienie…</Notice>
  if (save.isUnknown) return <Notice tone="warn">Nie wiemy, czy zamówienie doszło. Kliknij „Sprawdź i dokończ”, nie zapłacisz drugi raz.</Notice>
  if (save.refusal) return <Notice tone="error">Nie zamówiono. {reasons[save.refusal.status] ?? 'Serwer odmówił. Sprawdź cenę i spróbuj ponownie.'}</Notice>
  return isWaiting && <Notice tone="wait">Czekamy na cenę do zapłaty</Notice>
}
