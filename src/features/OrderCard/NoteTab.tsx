import { useState, type FormEvent } from 'react'
import { Leftover } from '@/components/Leftover'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { useReason } from '@/components/useReason'
import { changedByOthers, editNote, limit, problemOfNote, unsavedIn, type Draft } from '@/domain/note'
import { useTexts } from '@/integrations/language'
import { useKeptFocus } from '@/integrations/useKeptFocus'
import { useListedOrder, useOrderNote, type Order } from '@/queries/orders'
import { texts } from './NoteTab.texts'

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

function useNoteDraft(orderId: string, order: LastRead) {
  const save = useOrderNote(orderId)
  const [typed, setDraft] = useState<Draft | null>(null)
  const mine = typed ?? save.unsaved
  const draft = unsavedIn(mine, order?.note)
  const stage = stageOf(order, save)
  return { stage, isAtRisk: isTextAtRisk(stage, typed, draft), form: { order, save, mine, draft, setDraft } }
}

export function NoteTab({ orderId, order }: { orderId: string; order: LastRead }) {
  const t = useTexts(texts)
  const { stage, isAtRisk, form } = useNoteDraft(orderId, order)
  return (
    <div className="grid gap-6">
      {stage === 'unread' && <Listed orderId={orderId} />}
      {stage === 'gone' && <Notice tone="error">{t.gone}</Notice>}
      {(stage === 'gone' || stage === 'missing') && <Leftover label={t.yourNote} text={form.mine?.text} />}
      {(stage === 'open' || stage === 'unsure') && <NoteForm {...form} />}
      <LeaveGuard isUnsafe={isAtRisk} warning={t.leaving[stage === 'unsure' ? 'unsure' : 'open']} />
    </div>
  )
}

function Listed({ orderId }: { orderId: string }) {
  const t = useTexts(texts)
  const listed = useListedOrder(orderId)
  return listed?.note && <p className="wrap-anywhere whitespace-pre-wrap">{t.listedNote(listed.note)}</p>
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
  const { save } = props
  const form = useNoteForm(props)
  const t = useTexts(texts)
  const keepFocus = useKeptFocus()
  return (
    <form ref={keepFocus} tabIndex={-1} onSubmit={form.submit} className="grid gap-4 outline-none">
      <Field label={t.note} hint={t.limit(limit)} error={form.problem && textOfProblem(t, form.problem)}>
        <Textarea value={form.text} readOnly={save.isUndecided} onChange={form.type} />
      </Field>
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
  if (draft) return <Unsaved save={save} draft={draft} saved={order.note} />
  if (mine) return <Notice tone="good">{t.alreadySaved}</Notice>
  return save.isSavedNow && <Saved isMine={save.sent?.text === order.note} />
}

function Unknown({ refusal }: { refusal: Save['refusal'] }) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  return <Notice tone="warn">{[t.unknown, refusal && reasonOf(refusal), t.waysOut].filter(Boolean).join(' ')}</Notice>
}

function Unsaved({ save: { refusal, isKnownNotSaved }, draft, saved }: { save: Save; draft: Draft; saved: string }) {
  const t = useTexts(texts)
  const reasonOf = useReason(t.reasons)
  const theirs = changedByOthers(draft, saved) && t.theirs(saved)
  const refused = refusal && !(theirs && refusal.status === 412) && `${t.notSaved} ${reasonOf(refusal) ?? t.refused}`
  if (!theirs && !refused) return <p className="text-muted-foreground">{isKnownNotSaved ? t.knownNotSaved : t.unsaved}</p>
  return <Notice tone={refused ? 'error' : 'warn'}>{[refused, theirs].filter(Boolean).join(' ')}</Notice>
}

function Saved({ isMine }: { isMine: boolean }) {
  const t = useTexts(texts)
  return <Notice tone="saved">{isMine ? t.saved : t.savedThenChanged}</Notice>
}
