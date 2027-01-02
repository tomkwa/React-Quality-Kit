import { useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { Leftover } from '@/components/Leftover'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Dialog, DialogDescription } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useReason } from '@/components/useReason'
import { limit, problemOfReason } from '@/domain/cancellation'
import { useTexts } from '@/integrations/language'
import { useKeptFocus } from '@/integrations/useKeptFocus'
import { useOrderCancellation, type Order } from '@/queries/orders'
import { texts } from './CancelOrder.texts'

type Save = ReturnType<typeof useOrderCancellation>
type LastRead = Order | null
type Texts = (typeof texts)['pl']

function stageOf(order: LastRead, { isUndecided, refusal }: Save) {
  if (isUndecided) return 'unsure'
  if (refusal?.status === 410) return 'gone'
  if (order === null) return 'missing'
  return order.cancelled === null ? 'open' : 'cancelled'
}

function isTextAtRisk(stage: ReturnType<typeof stageOf>, typed: string | null, reason: string) {
  if (stage === 'gone') return false
  if (stage === 'missing') return Boolean(typed)
  return stage === 'unsure' || (stage === 'open' && reason !== '')
}

function useCancelling(orderId: string, order: LastRead) {
  const save = useOrderCancellation(orderId)
  const [dialog, setDialog] = useState<'closed' | 'open' | 'done'>('closed')
  const [typed, setTyped] = useState<string | null>(null)
  const reason = typed ?? save.unsaved?.reason ?? ''
  const stage = stageOf(order, save)
  const canCancel = stage === 'open' || stage === 'unsure'
  const finish = () => {
    setTyped(null)
    setDialog('done')
  }
  return {
    save,
    reason,
    stage,
    isAtRisk: isTextAtRisk(stage, typed, reason),
    canCancel,
    isOpen: dialog === 'open' && canCancel,
    isOver: dialog === 'done' || !canCancel,
    isReady: stage === 'open' && problemOfReason(reason) === null,
    ask: () => setDialog('open'),
    close: () => setDialog('closed'),
    type: (event: { target: { value: string } }) => {
      save.forget()
      setTyped(event.target.value)
    },
    canDiscard: stage === 'open' && reason !== '',
    discard: () => {
      save.forget()
      setTyped(null)
    },
    submit: (event: FormEvent) => {
      event.preventDefault()
      if (save.isUnknown) save.repeat(finish)
      else if (order && stage === 'open' && problemOfReason(reason) === null) save.save({ reason, version: order.version }, finish)
    },
    giveUp: () => save.giveUp(),
  }
}

type Cancelling = ReturnType<typeof useCancelling>

export function CancelOrder({ orderId, order }: { orderId: string; order: LastRead }) {
  const t = useTexts(texts)
  const cancelling = useCancelling(orderId, order)
  const place = useRef<HTMLDivElement>(null)
  const keepFocus = useKeptFocus()
  const { stage, canCancel, isOpen } = cancelling
  return (
    <div ref={keepFocus} tabIndex={-1} className="grid justify-items-start outline-none">
      <div ref={place} tabIndex={-1} className="grid justify-items-start gap-3 outline-none not-empty:mb-3">
        {!canCancel && <Ended order={order} isGone={stage === 'gone'} reason={cancelling.reason} />}
        {canCancel && !isOpen && <CancelState {...cancelling} />}
      </div>
      {canCancel && <Offers {...cancelling} />}
      <CancelDialog cancelling={cancelling} title={t.title(orderId)} finalFocus={cancelling.isOver ? place : true} />
      <LeaveGuard isUnsafe={cancelling.isAtRisk} warning={t.leaving[stage === 'unsure' ? 'unsure' : 'open']} />
    </div>
  )
}

function Offers({ ask, canDiscard, discard }: Cancelling) {
  const t = useTexts(texts)
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="outline" size="lg" onClick={ask}>
        {t.open}
      </Button>
      {canDiscard && (
        <Button type="button" variant="ghost" size="lg" onClick={discard}>
          {t.discard}
        </Button>
      )}
    </div>
  )
}

function Ended({ order, isGone, reason }: { order: LastRead; isGone: boolean; reason: string }) {
  const t = useTexts(texts)
  if (isGone) return <Notice tone="error">{t.gone}</Notice>
  return order ? <Cancelled because={order.cancelled ?? ''} mine={reason} /> : <Leftover label={t.yourReason} text={reason} />
}

function Cancelled({ because, mine }: { because: string; mine: string }) {
  const t = useTexts(texts)
  const isByOthers = mine !== '' && mine !== because
  return (
    <>
      <Notice tone="stopped" title={t.cancelled}>{t.because(because)}</Notice>
      {isByOthers && <Notice tone="warn">{t.byOthers(mine)}</Notice>}
    </>
  )
}

type DialogProps = { cancelling: Cancelling; title: string; finalFocus: true | RefObject<HTMLElement | null> }

function CancelDialog({ cancelling, title, finalFocus }: DialogProps) {
  const t = useTexts(texts)
  const id = useId()
  const { save, reason } = cancelling
  const problem = problemOfReason(reason)
  return (
    <Dialog open={cancelling.isOpen} onClose={cancelling.close} title={title} finalFocus={finalFocus} footer={<Ways cancelling={cancelling} form={id} />}>
      <DialogDescription>{t.meaning}</DialogDescription>
      <form id={id} onSubmit={cancelling.submit}>
        <Field label={t.reason} hint={t.help(limit)} error={problem && textOfProblem(t, problem)}>
          <Input value={reason} readOnly={save.isUndecided} autoComplete="off" onChange={cancelling.type} />
        </Field>
      </form>
      {cancelling.isOpen && <CancelState {...cancelling} />}
    </Dialog>
  )
}

function textOfProblem(t: Texts, problem: NonNullable<ReturnType<typeof problemOfReason>>) {
  if (problem.kind === 'empty') return null
  return problem.kind === 'hidden' ? t.hidden : t.tooLong(problem.over)
}

function Ways({ cancelling, form }: { cancelling: Cancelling; form: string }) {
  const t = useTexts(texts)
  const { save } = cancelling
  if (save.isUnknown)
    return (
      <>
        <Button type="button" variant="outline" size="lg" onClick={cancelling.giveUp}>
          {t.giveUp}
        </Button>
        <Button type="submit" form={form} size="lg">
          {t.checkAndFinish}
        </Button>
      </>
    )
  return (
    <>
      <Button type="button" variant="outline" size="lg" disabled={save.isSaving} focusableWhenDisabled onClick={cancelling.close}>
        {t.keep}
      </Button>
      <Button type="submit" form={form} variant="destructive" size="lg" disabled={!cancelling.isReady} focusableWhenDisabled>
        {t.cancel}
      </Button>
    </>
  )
}

function CancelState({ save, reason, isOpen }: Cancelling) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  const why = save.refusal && reasonOf(save.refusal)
  if (save.isSaving) return <Notice tone="wait">{save.isChecking ? t.checking : t.saving}</Notice>
  if (save.isUnknown) return <Notice tone="warn">{[t.unknown, why, isOpen ? t.waysOut : t.openAgain].filter(Boolean).join(' ')}</Notice>
  if (save.refusal) return <Notice tone="error">{`${t.notCancelled} ${why ?? t.refused}`}</Notice>
  return <Unsent isKnown={save.isKnownNotSaved} isReminded={!isOpen && reason !== ''} />
}

function Unsent({ isKnown, isReminded }: { isKnown: boolean; isReminded: boolean }) {
  const t = useTexts(texts)
  return (isKnown || isReminded) && <p className="text-muted-foreground">{isKnown ? t.knownNotCancelled : t.unsent}</p>
}
