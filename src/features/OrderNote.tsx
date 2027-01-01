import { useId, useState, type FormEvent } from 'react'
import { BackToList } from '@/components/BackToList'
import { InvoiceText } from '@/components/orders/InvoiceText'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useReason } from '@/components/useReason'
import { changedByOthers, editNote, limit, problemOfNote, unsavedIn, type Draft } from '@/domain/orders/note'
import { useTexts } from '@/integrations/language'
import { useListedOrder, useOrder, useOrderNote, type Order } from '@/queries/orders'
import { texts } from './OrderNote.texts'

type Save = ReturnType<typeof useOrderNote>
type Texts = (typeof texts)['pl']
type LastRead = Order | null | undefined

function stageOf(order: LastRead, save: Save) {
  if (save.isUndecided) return 'unsure'
  if (save.refusal?.status === 410) return 'gone'
  if (order === null) return 'missing'
  return order ? 'open' : 'unread'
}

function isTextAtRisk(stage: ReturnType<typeof stageOf>, typed: Draft | null, draft: Draft | null) {
  if (stage === 'gone') return false
  return stage === 'missing' ? Boolean(typed?.text) : draft !== null
}

export function OrderNote({ orderId }: { orderId: string }) {
  const t = useTexts(texts)
  const order = useOrder(orderId)
  const save = useOrderNote(orderId)
  const [typed, setTyped] = useState<Draft | null>(null)
  const mine = typed ?? save.unsaved
  const draft = unsavedIn(mine, order.data?.note)
  const stage = stageOf(order.data, save)
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      <BackToList to="/orders">{t.back}</BackToList>
      <h1 className="text-xl font-semibold wrap-anywhere">{t.title(orderId)}</h1>
      {stage !== 'unsure' && stage !== 'gone' && <Reading orderId={orderId} order={order} />}
      {(stage === 'gone' || stage === 'missing') && <NoOrder reason={t.noOrder[stage]} mine={mine} />}
      {(stage === 'open' || stage === 'unsure') && (
        <NoteForm order={order.data} save={save} mine={mine} draft={draft} setDraft={setTyped} />
      )}
      <LeaveGuard isUnsafe={isTextAtRisk(stage, typed, draft)} warning={t.leaving[stage === 'unsure' ? 'unsure' : 'open']} />
    </main>
  )
}

function Reading({ orderId, order }: { orderId: string; order: ReturnType<typeof useOrder> }) {
  const t = useTexts(texts)
  if (order.data === undefined) return <Listed orderId={orderId} order={order} />
  return order.isError && <LoadProblem text={order.data ? t.notRefreshed : t.notLoaded} query={order} />
}

function Listed({ orderId, order }: { orderId: string; order: ReturnType<typeof useOrder> }) {
  const t = useTexts(texts)
  const listed = useListedOrder(orderId)
  return (
    <>
      {listed && (
        <p>
          <InvoiceText {...listed} />
        </p>
      )}
      {listed?.note && <p className="wrap-anywhere whitespace-pre-wrap">{t.listedNote(listed.note)}</p>}
      {order.isPending && <Notice tone="wait">{t.loading}</Notice>}
      {order.isError && <LoadProblem text={listed ? `${t.notLoaded} ${t.fromList}` : t.notLoaded} query={order} />}
    </>
  )
}

function NoOrder({ reason, mine }: { reason: string; mine: Draft | undefined }) {
  const t = useTexts(texts)
  const id = useId()
  return (
    <>
      <Notice tone="error">{reason}</Notice>
      {mine?.text && (
        <div className="grid gap-2">
          <Label htmlFor={id}>{t.yourNote}</Label>
          <Textarea id={id} readOnly value={mine.text} />
        </div>
      )}
    </>
  )
}

type FormProps = { order: LastRead; save: Save; mine: Draft | undefined; draft: Draft | null; setDraft: (draft: Draft | null) => void }

function useNoteForm({ order, save, draft, setDraft }: FormProps) {
  const saved = order?.note ?? ''
  const text = draft ? draft.text : saved
  const problem = problemOfNote(text)
  const isReady = !save.isUndecided && draft !== null && problem === null
  const change = (next: Draft | null) => {
    save.forget()
    setDraft(next)
  }
  const finish = () => setDraft(null)
  return {
    text,
    problem,
    canSubmit: isReady || save.isUnknown,
    submitAs: save.isUnknown ? ('checkAndFinish' as const) : changedByOthers(draft, saved) ? ('replace' as const) : ('save' as const),
    canDiscard: draft !== null && !save.isUndecided,
    discard: () => change(null),
    giveUp: () => save.giveUp(finish),
    type: (event: { target: { value: string } }) => change(editNote(draft, saved, event.target.value)),
    submit: (event: FormEvent) => {
      event.preventDefault()
      if (save.isUnknown) save.repeat(finish)
      else if (order && draft && isReady) save.save({ ...draft, version: order.version }, finish)
    },
  }
}

function NoteForm(props: FormProps) {
  const { order, save } = props
  const form = useNoteForm(props)
  const t = useTexts(texts)
  const id = useId()
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      {order && (
        <p>
          <InvoiceText {...order} />
        </p>
      )}
      <Label htmlFor={id}>{t.note}</Label>
      <Textarea
        id={id}
        value={form.text}
        readOnly={save.isUndecided}
        aria-invalid={form.problem !== null}
        aria-describedby={`${id}-help`}
        onChange={form.type}
      />
      <p id={`${id}-help`} className={`text-sm ${form.problem ? 'text-destructive' : 'text-muted-foreground'}`}>
        {form.problem ? textOfProblem(t, form.problem) : t.limit(limit)}
      </p>
      <div className="min-h-12">
        <NoteState {...props} />
      </div>
      <div className="flex justify-end gap-3">
        {form.canDiscard && (
          <Button type="button" variant="outline" size="lg" onClick={form.discard}>
            {t.discard}
          </Button>
        )}
        {save.isUnknown && (
          <Button type="button" variant="outline" size="lg" onClick={form.giveUp}>
            {t.giveUp}
          </Button>
        )}
        <Button type="submit" size="lg" disabled={!form.canSubmit} focusableWhenDisabled>
          {t[form.submitAs]}
        </Button>
      </div>
    </form>
  )
}

const textOfProblem = (t: Texts, problem: NonNullable<ReturnType<typeof problemOfNote>>) => (problem.kind === 'hidden' ? t.hidden : t.tooLong(problem.over))

function NoteState({ order, save, mine, draft }: FormProps) {
  const t = useTexts(texts)
  if (save.isSaving) return <Notice tone="wait">{save.isChecking ? t.checking : t.saving}</Notice>
  if (save.isUnknown) return <Unknown refusal={save.refusal} />
  if (!order) return null
  if (draft) return <Unsaved refusal={save.refusal} draft={draft} saved={order.note} />
  if (mine) return <Notice tone="good">{t.alreadySaved}</Notice>
  return save.isSavedNow && <Saved isMine={save.sent?.text === order.note} />
}

function Unknown({ refusal }: { refusal: Save['refusal'] }) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  return <Notice tone="warn">{[t.unknown, refusal && reasonOf(refusal), t.waysOut].filter(Boolean).join(' ')}</Notice>
}

function Unsaved({ refusal, draft, saved }: { refusal: Save['refusal']; draft: Draft; saved: string }) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  const theirs = changedByOthers(draft, saved) && t.theirs(saved)
  const refused = refusal && !(theirs && refusal.status === 412) && `${t.notSaved} ${reasonOf(refusal) ?? t.refused}`
  if (!theirs && !refused) return <p className="text-muted-foreground">{t.unsaved}</p>
  return <Notice tone={refused ? 'error' : 'warn'}>{[refused, theirs].filter(Boolean).join(' ')}</Notice>
}

function Saved({ isMine }: { isMine: boolean }) {
  const t = useTexts(texts)
  return <Notice tone="saved">{isMine ? t.saved : t.savedThenChanged}</Notice>
}
