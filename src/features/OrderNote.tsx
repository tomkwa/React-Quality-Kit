import { useId, useState, type FormEvent } from 'react'
import { BackToList } from '@/components/BackToList'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { invoiceText } from '@/domain/invoice'
import { changedByOthers, editNote, problemOfNote, unsavedIn, type Draft } from '@/domain/note'
import { useListedOrder, useOrder, useOrderNote, type Order } from '@/queries/orders'

type Save = ReturnType<typeof useOrderNote>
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
  const order = useOrder(orderId)
  const save = useOrderNote(orderId)
  const [typed, setTyped] = useState<Draft | null>(null)
  const mine = typed ?? save.unsaved
  const draft = unsavedIn(mine, order.data?.note)
  const stage = stageOf(order.data, save)
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      <BackToList to="/orders">Wróć do listy</BackToList>
      <h1 className="text-xl font-semibold wrap-anywhere">Zamówienie {orderId}</h1>
      {stage !== 'unsure' && stage !== 'gone' && <Reading orderId={orderId} order={order} />}
      {(stage === 'gone' || stage === 'missing') && <NoOrder reason={reasonsOfNoOrder[stage]} mine={mine} />}
      {(stage === 'open' || stage === 'unsure') && (
        <NoteForm order={order.data} save={save} mine={mine} draft={draft} setDraft={setTyped} />
      )}
      <LeaveGuard isUnsafe={isTextAtRisk(stage, typed, draft)} warning={warnings[stage === 'unsure' ? 'unsure' : 'open']} />
    </main>
  )
}

const warnings = {
  unsure: 'Nie wiemy jeszcze, czy notatka się zapisze. Po powrocie sprawdź, co jest zapisane.',
  open: 'Notatka nie jest zapisana. Po wyjściu Twój tekst może przepaść.',
}

function Reading({ orderId, order }: { orderId: string; order: ReturnType<typeof useOrder> }) {
  if (order.data === undefined) return <Listed orderId={orderId} order={order} />
  return order.isError && <LoadProblem text={order.data ? 'Nie udało się odświeżyć danych. Widzisz poprzednie.' : 'Nie udało się wczytać zamówienia.'} query={order} />
}

function Listed({ orderId, order }: { orderId: string; order: ReturnType<typeof useOrder> }) {
  const listed = useListedOrder(orderId)
  return (
    <>
      {listed && <p>{invoiceText(listed)}</p>}
      {listed?.note && <p className="wrap-anywhere whitespace-pre-wrap">Notatka: {listed.note}</p>}
      {order.isPending && <Notice tone="wait">Wczytuję…</Notice>}
      {order.isError && <LoadProblem text={`Nie udało się wczytać zamówienia.${listed ? ' Widzisz dane z listy.' : ''}`} query={order} />}
    </>
  )
}

const reasonsOfNoOrder = {
  gone: 'Notatka się zapisała, ale ktoś usunął potem to zamówienie.',
  missing: 'Nie ma takiego zamówienia. Ktoś mógł je usunąć albo adres jest niepełny.',
}

function NoOrder({ reason, mine }: { reason: string; mine: Draft | undefined }) {
  const id = useId()
  return (
    <>
      <Notice tone="error">{reason}</Notice>
      {mine?.text && (
        <div className="grid gap-2">
          <Label htmlFor={id}>Twoja notatka, możesz ją skopiować</Label>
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
    submitLabel: save.isUnknown ? 'Sprawdź i dokończ' : changedByOthers(draft, saved) ? 'Zastąp notatkę' : 'Zapisz notatkę',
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
  const id = useId()
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      {order && <p>{invoiceText(order)}</p>}
      <Label htmlFor={id}>Notatka</Label>
      <Textarea
        id={id}
        value={form.text}
        readOnly={save.isUndecided}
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
        {save.isUnknown && (
          <Button type="button" variant="outline" size="lg" onClick={form.giveUp}>
            Porzuć próbę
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
  401: 'Wygasło logowanie. Zaloguj się w drugiej karcie i spróbuj ponownie.',
  403: 'Nie masz prawa zmieniać tej notatki.',
  404: 'Nie ma już takiego zamówienia.',
  412: 'Zamówienie zmieniło się w międzyczasie. Sprawdź je i zapisz ponownie.',
  429: 'Za dużo prób naraz. Odczekaj chwilę i spróbuj ponownie.',
}

function NoteState({ order, save, mine, draft }: FormProps) {
  if (save.isSaving) return <Notice tone="wait">{save.isChecking ? 'Sprawdzam, co jest zapisane…' : 'Zapisuję notatkę…'}</Notice>
  if (save.isUnknown) return <Unknown refusal={save.refusal} />
  if (!order) return null
  if (draft) return <Unsaved refusal={save.refusal} draft={draft} saved={order.note} />
  if (mine) return <Notice tone="good">Taka notatka jest już zapisana.</Notice>
  return save.isSavedNow && <Saved isMine={save.sent?.text === order.note} />
}

function Unknown({ refusal }: { refusal: Save['refusal'] }) {
  const waysOut = 'Kliknij „Sprawdź i dokończ”, nie zapisze się drugi raz. Żeby poprawić tekst, porzuć próbę.'
  return <Notice tone="warn">{['Nie wiemy, czy notatka się zapisała.', refusal && reasons[refusal.status], waysOut].filter(Boolean).join(' ')}</Notice>
}

function Unsaved({ refusal, draft, saved }: { refusal: Save['refusal']; draft: Draft; saved: string }) {
  const theirs = changedByOthers(draft, saved) && `Ktoś zmienił notatkę na: „${saved}”. Twoja nie jest zapisana. Zastąp tamtą albo odrzuć swoją.`
  const refused = refusal && !(theirs && refusal.status === 412) && `Nie zapisano. ${reasons[refusal.status] ?? 'Serwer odmówił. Spróbuj ponownie.'}`
  if (!theirs && !refused) return <p className="text-muted-foreground">Masz niezapisane zmiany.</p>
  return <Notice tone={refused ? 'error' : 'warn'}>{[refused, theirs].filter(Boolean).join(' ')}</Notice>
}

const Saved = ({ isMine }: { isMine: boolean }) => (
  <Notice tone="good">{isMine ? 'Zapisano notatkę.' : 'Zapisano, ale potem ktoś zmienił notatkę. Widzisz jego wersję.'}</Notice>
)
