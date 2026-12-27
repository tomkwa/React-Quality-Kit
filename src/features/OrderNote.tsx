import { useId, useState, type FormEvent } from 'react'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { invoiceText } from '@/domain/invoice'
import { changedByOthers, editNote, problemOfNote, unsavedIn, type Draft } from '@/domain/note'
import { useOrder, useOrderNote, type Order } from '@/queries/orders'

type Save = ReturnType<typeof useOrderNote>

export function OrderNote({ orderId }: { orderId: string }) {
  const order = useOrder(orderId)
  const save = useOrderNote(orderId)
  const [typed, setTyped] = useState<Draft | null>(null)
  const draft = unsavedIn(typed ?? save.unsaved, order.data?.note)
  const isUnsure = save.isSaving || save.isUnknown
  const isRemoved = save.refusal?.status === 410
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      <h1 className="text-xl font-semibold">Zamówienie</h1>
      <Reading order={order} />
      {order.data === null && <Missing isSaved={isRemoved} typed={draft?.text} />}
      {order.data && <NoteForm order={order.data} isFresh={!order.isError} save={save} draft={draft} setDraft={setTyped} />}
      <LeaveGuard isUnsafe={draft !== null && !isRemoved} warning={warnings[isUnsure ? 'unsure' : 'open']} />
    </main>
  )
}

const warnings = {
  unsure: 'Nie wiemy jeszcze, czy notatka się zapisze. Po powrocie sprawdź, co jest zapisane.',
  open: 'Notatka nie jest zapisana. Po wyjściu Twój tekst może przepaść.',
}

function Reading({ order }: { order: ReturnType<typeof useOrder> }) {
  if (order.isPending) return <Notice tone="wait">Wczytuję…</Notice>
  return order.isError && <LoadProblem text={order.data ? 'Nie udało się odświeżyć danych. Widzisz poprzednie.' : 'Nie udało się wczytać zamówienia.'} query={order} />
}

const removed = 'Notatka się zapisała, ale ktoś usunął potem to zamówienie.'

function Missing({ isSaved, typed }: { isSaved: boolean; typed: string | undefined }) {
  const id = useId()
  return (
    <>
      <Notice tone="error">{isSaved ? removed : 'Nie ma takiego zamówienia. Ktoś mógł je usunąć albo adres jest niepełny.'}</Notice>
      {typed && (
        <div className="grid gap-2">
          <Label htmlFor={id}>{isSaved ? 'Treść notatki, możesz ją skopiować' : 'Twoja niezapisana notatka, możesz ją skopiować'}</Label>
          <Textarea id={id} readOnly value={typed} />
        </div>
      )}
    </>
  )
}

type FormProps = { order: Order; isFresh: boolean; save: Save; draft: Draft | null; setDraft: (draft: Draft | null) => void }

function useNoteForm({ order, save, draft, setDraft }: FormProps) {
  const text = draft?.text ?? order.note
  const problem = problemOfNote(text)
  const isLocked = save.isSaving || save.isUnknown
  const isReady = !isLocked && draft !== null && problem === null
  const change = (next: Draft | null) => {
    save.reset()
    setDraft(next)
  }
  return {
    text,
    problem,
    isLocked,
    canSubmit: isReady || save.isUnknown,
    submitLabel: save.isUnknown ? 'Sprawdź i dokończ' : changedByOthers(draft, order.note) ? 'Zastąp notatkę' : 'Zapisz notatkę',
    canDiscard: draft !== null && !isLocked,
    discard: () => change(null),
    type: (event: { target: { value: string } }) => change(editNote(draft, order.note, event.target.value)),
    submit: (event: FormEvent) => {
      event.preventDefault()
      const finish = () => setDraft(null)
      if (save.isUnknown) save.repeat(finish)
      else if (draft && isReady) save.save({ ...draft, version: order.version }, finish)
    },
  }
}

function NoteForm(props: FormProps) {
  const { order } = props
  const form = useNoteForm(props)
  const id = useId()
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <p>{invoiceText(order)}</p>
      <Label htmlFor={id}>Notatka</Label>
      <Textarea
        id={id}
        value={form.text}
        readOnly={form.isLocked}
        aria-invalid={form.problem !== null}
        aria-describedby={`${id}-help`}
        onChange={form.type}
      />
      <p id={`${id}-help`} className={`text-sm ${form.problem ? 'text-destructive' : 'text-muted-foreground'}`}>
        {form.problem ?? 'Najwyżej 500 znaków.'}
      </p>
      <div className="min-h-12">
        <NoteState {...props} />
      </div>
      <div className="flex justify-end gap-3">
        {form.canDiscard && (
          <Button type="button" variant="outline" size="lg" onClick={form.discard}>
            Odrzuć moje zmiany
          </Button>
        )}
        <Button type="submit" size="lg" disabled={!form.canSubmit} focusableWhenDisabled>
          {form.submitLabel}
        </Button>
      </div>
    </form>
  )
}

const reasons: Record<number, string> = {
  401: 'Wygasło logowanie. Zaloguj się w drugiej karcie i zapisz ponownie.',
  403: 'Nie masz prawa zmieniać tej notatki.',
  412: 'Zamówienie zmieniło się w międzyczasie. Sprawdź je i zapisz ponownie.',
}

function problemOfSave({ refusal }: Save, isReplaced: boolean) {
  if (!refusal || (isReplaced && refusal.status === 412)) return null
  if (refusal.status === 410) return removed
  return `Nie zapisano. ${reasons[refusal.status] ?? 'Serwer odmówił. Spróbuj ponownie.'}`
}

function NoteState({ order, isFresh, save, draft }: FormProps) {
  const isReplaced = changedByOthers(draft, order.note)
  const problem = problemOfSave(save, isReplaced)
  if (save.isSaving) return <Notice tone="wait">Zapisuję notatkę…</Notice>
  if (save.isUnknown) return <Notice tone="warn">Nie wiemy, czy notatka się zapisała. Kliknij „Sprawdź i dokończ”, nie zapisze się drugi raz.</Notice>
  if (problem) return <Notice tone="error">{problem}</Notice>
  if (isReplaced) return <Notice tone="warn">Ktoś zmienił notatkę na: „{order.note}”. Twoja nie jest zapisana. Zastąp tamtą albo odrzuć swoją.</Notice>
  if (draft) return <p className="text-muted-foreground">Masz niezapisane zmiany.</p>
  return save.saved && save.sent && isFresh && <Saved isMine={save.sent.text === order.note} />
}

const Saved = ({ isMine }: { isMine: boolean }) => (
  <Notice tone="good">{isMine ? 'Zapisano notatkę.' : 'Zapisano, ale potem ktoś zmienił notatkę. Widzisz jego wersję.'}</Notice>
)
