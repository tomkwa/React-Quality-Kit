import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { InvoiceText } from '@/components/orders/InvoiceText'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useReason } from '@/components/useReason'
import { maximum, moneyIn, parseCents, problemOfPrice } from '@/domain/money'
import { useLanguage, useTexts } from '@/integrations/language'
import { useNewOrder, useOrder, useQuote, type Order } from '@/queries/orders'
import { texts } from './Checkout.texts'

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
  const t = useTexts(texts)
  const order = useOrder(orderId)
  const save = useNewOrder(orderId)
  const stage = stageOf(order.data, save)
  const hasForm = stage === 'open' || stage === 'unsure'
  const form = useOrderForm(save, stage === 'open')
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      {!knownWithoutReading.has(stage) && <Reading order={order} />}
      {hasForm && <OrderForm save={save} form={form} />}
      {!hasForm && stage !== 'unread' && <Result outcome={stage} order={stage === 'gone' ? null : (order.data ?? save.saved)} />}
      <LeaveGuard isUnsafe={hasForm && form.isTouched} warning={t.leaving[stage === 'unsure' ? 'unsure' : 'open']} />
    </main>
  )
}

function Reading({ order }: { order: ReturnType<typeof useOrder> }) {
  const t = useTexts(texts)
  if (order.isPending) return <Notice tone="wait">{t.loading}</Notice>
  return order.isError && <LoadProblem text={t.notRead} query={order} />
}

const tones = { placed: 'saved', taken: 'error', found: 'good', gone: 'error' } as const

function Result({ outcome, order }: { outcome: keyof typeof tones; order: Order | null | undefined }) {
  const t = useTexts(texts)
  const { title, text } = t.outcomes[outcome]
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
        <Notice tone={tones[outcome]}>
          {text} {order && <InvoiceText {...order} />}
        </Notice>
        {order && (
          <Link to="/orders/$orderId" params={{ orderId: order.orderId }} className="flex min-h-11 items-center underline underline-offset-4">
            {t.seeOrder}
          </Link>
        )}
        <Button type="button" variant="outline" size="lg" onClick={startNew}>
          {t.startNew}
        </Button>
      </CardContent>
    </Card>
  )
}

function useOrderForm(save: Save, canEdit: boolean) {
  const { typedMoney } = moneyIn(useLanguage())
  const [price, setPrice] = useState(() => (save.unsaved ? typedMoney(save.unsaved.amountCents) : ''))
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
  const t = useTexts(texts)
  const id = useId()
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{t.title}</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.submit} className="grid gap-6">
          <fieldset disabled={form.isLocked} className="grid gap-6 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}price`}>{t.price}</Label>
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
                {form.problem ? <PriceProblem problem={form.problem} /> : t.priceHint}
              </p>
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}discount`}>{t.discount}</Label>
              <Select
                id={`${id}discount`}
                value={form.discount}
                onChange={form.change(form.setDiscount)}
              >
                {discounts.map((percent) => (
                  <option key={percent} value={percent}>
                    {percent}%
                  </option>
                ))}
              </Select>
            </div>
          </fieldset>
          <Due quote={form.quote} />
          <div className="min-h-12">
            <OrderState save={save} isWaiting={form.quote.isFetching} />
          </div>
          <div className="flex justify-end gap-3">
            {save.isUnknown && (
              <Button type="button" variant="outline" size="lg" onClick={() => save.giveUp()}>
                {t.giveUp}
              </Button>
            )}
            <Button type="submit" size="lg" disabled={!form.canSubmit} focusableWhenDisabled>
              {save.isUnknown ? t.checkAndFinish : t.order}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function PriceProblem({ problem }: { problem: NonNullable<ReturnType<typeof problemOfPrice>> }) {
  const t = useTexts(texts)
  const { money, typedMoney } = moneyIn(useLanguage())
  return problem === 'tooMuch' ? t.tooMuch(money(maximum)) : t.notAnAmount(typedMoney(4_550))
}

function Due({ quote }: { quote: ReturnType<typeof useQuote> }) {
  const t = useTexts(texts)
  const { money } = moneyIn(useLanguage())
  return (
    <>
      <p className="flex items-baseline justify-between text-lg">
        {t.due}
        <output className="text-2xl font-semibold tabular-nums" aria-label={t.due}>
          {quote.data === undefined ? '—' : money(quote.data)}
        </output>
      </p>
      {quote.isError && <LoadProblem text={t.notCounted} query={quote} />}
    </>
  )
}

function OrderState({ save, isWaiting }: { save: Save; isWaiting: boolean }) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  if (save.isSaving) return <Notice tone="wait">{save.isChecking ? t.checking : t.sending}</Notice>
  if (save.isUnknown) return <Unknown refusal={save.refusal} />
  if (save.refusal) return <Notice tone="error">{`${t.notOrdered} ${reasonOf(save.refusal) ?? t.refused}`}</Notice>
  return isWaiting && <Notice tone="wait">{t.waitingForPrice}</Notice>
}

function Unknown({ refusal }: { refusal: Save['refusal'] }) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  return <Notice tone="warn">{[t.unknown, refusal && reasonOf(refusal), t.waysOut].filter(Boolean).join(' ')}</Notice>
}
