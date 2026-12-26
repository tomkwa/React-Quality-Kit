import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import { Label } from '@/components/ui/label'
import type { Status, Values } from '@/domain/draft'
import type { Form } from '@/queries/useSave'
import { changeOf, labelOf, messages, type Message, type SaveTexts } from './saveMessages'

type Control = {
  id: string
  value: string
  onChange: (event: { target: { value: string } }) => void
  'aria-describedby': string
  'aria-invalid': boolean
}
type Help = { hint?: string; error?: string | false }
type Field<Name> = (name: Name, control: (props: Control) => ReactNode, help?: Help) => ReactNode

type SaveFormProps<Doc, V extends Values> = {
  form: Form<Doc, V>
  texts: SaveTexts<keyof V & string>
  blocked?: string | false
  amount?: string | undefined
  children: (edit: { doc: Doc; field: Field<keyof V & string> }) => ReactNode
}

const colors = {
  quiet: 'text-muted-foreground',
  good: 'font-medium text-green-900',
  warn: 'border-amber-300 bg-amber-50 text-amber-900',
  info: 'border-sky-300 bg-sky-50 text-sky-900',
  error: 'border-red-300 bg-red-50 text-red-900',
}
const icons = { quiet: null, good: 'check', warn: 'warn', info: 'info', error: 'error' } as const

const locked = new Set<Status>(['saving', 'checking', 'unknown'])
const settled = new Set<Status>(['saved', 'discarded'])
const discardable = new Set<Status>(['edited', 'restored', 'other', 'refused', 'corrected'])
const problems = {
  loading: 'Wczytuję…',
  missing: 'Nie ma tu nic do pokazania. Ktoś mógł to usunąć albo adres jest niepełny.',
  failed: 'Nie udało się wczytać danych.',
}

function NotLoaded({ problem, reload, hasDraft }: { problem: keyof typeof problems; reload: () => void; hasDraft: boolean }) {
  if (problem === 'loading') return <p role="status">{problems.loading}</p>
  return (
    <div role="alert" className="grid justify-items-start gap-4">
      {problems[problem]} {hasDraft && 'Twoje niezapisane wpisy czekają w tej przeglądarce.'}
      <Button type="button" variant="outline" size="lg" onClick={reload}>
        Wczytaj ponownie
      </Button>
    </div>
  )
}

function Badge({ tone, icon, children }: { tone: 'warn' | 'info'; icon: 'clock' | 'info'; children: ReactNode }) {
  return (
    <span className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[0.8125rem] ${colors[tone]}`}>
      <Icon name={icon} />
      {children}
    </span>
  )
}

type Conflict = Pick<Form<unknown, Values>, 'status' | 'draft' | 'latest' | 'own' | 'others'>

function FieldBadge({ form, name }: { form: Conflict; name: string }) {
  const { status, own, others } = form
  if (status === 'other' && others.includes(name))
    return (
      <Badge tone="info" icon="info">
        Zmienił ktoś inny{changeOf(form, name) && `: ${changeOf(form, name)}`}
      </Badge>
    )
  if (!own.includes(name) || (status !== 'other' && status !== 'restored')) return null
  return (
    <Badge tone="warn" icon="clock">
      {status === 'other' ? 'Twoja zmiana — jeszcze niezapisana' : 'Niezapisana zmiana'}
    </Badge>
  )
}

function Choice({ label, before, options }: { label: string; before: string; options: { title: string; value: string; meta: string; isChosen: boolean; choose: () => void }[] }) {
  const group = useId()
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 font-medium">{label}</legend>
      <p className="rounded-md border bg-muted px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">Wcześniej było: {before || 'puste'}</p>
      {options.map(({ title, value, meta, isChosen, choose }) => (
        <label
          key={title}
          className="grid min-h-22 cursor-pointer gap-1 rounded-lg border-2 px-4 py-3 has-checked:border-primary has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <span className="flex items-center justify-between gap-2 text-sm font-semibold">
            {title}
            <input type="radio" name={group} checked={isChosen} onChange={choose} className="size-5 min-h-0! accent-primary" />
          </span>
          <span className="text-lg wrap-anywhere whitespace-pre-wrap">{value || 'puste'}</span>
          <span className="text-[0.8125rem] text-muted-foreground">{meta}</span>
        </label>
      ))}
    </fieldset>
  )
}

type Choosing = Pick<Form<unknown, Values>, 'draft' | 'latest' | 'clashes' | 'choose'>

function ClashDialog({ form, labels, open, show }: { form: Choosing; labels: Values; open: boolean; show: (next: 'auto' | 'closed') => void }) {
  const [theirs, setTheirs] = useState<string[]>([])
  const { draft, latest, clashes, choose } = form
  const close = () => show('closed')
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Ktoś zmienił to samo pole"
      footer={
        <>
          <Button type="button" variant="outline" className="h-11 px-4" onClick={close}>
            Wróć do formularza
          </Button>
          <Button
            type="button"
            className="h-11 px-4"
            onClick={() => {
              show('auto')
              choose(theirs)
            }}
          >
            Zapisz wybraną wartość
          </Button>
        </>
      }
    >
      <p>Wybierz, co ma zostać.</p>
      {clashes.map((name) => {
        const rest = theirs.filter((other) => other !== name)
        return (
          <Choice
            key={name}
            label={labelOf(labels, name)}
            before={draft?.base[name] ?? ''}
            options={[
              { title: 'Zostaw moją wartość', value: draft?.mine[name] ?? '', meta: 'Twoja zmiana', isChosen: !theirs.includes(name), choose: () => setTheirs(rest) },
              { title: 'Użyj zapisanej wartości', value: latest[name] ?? '', meta: 'Zapisał ktoś inny', isChosen: theirs.includes(name), choose: () => setTheirs([...rest, name]) },
            ]}
          />
        )
      })}
    </Dialog>
  )
}

function DiscardButton({ discard }: { discard: () => void }) {
  const [isAsking, setIsAsking] = useState(false)
  const close = () => setIsAsking(false)
  return (
    <>
      <Button type="button" variant="outline" className="h-11 px-4" onClick={() => setIsAsking(true)}>
        Odrzuć moje zmiany
      </Button>
      <Dialog
        open={isAsking}
        onClose={close}
        title="Odrzucić niezapisane zmiany?"
        footer={
          <>
            <Button type="button" variant="outline" className="h-11 px-4" onClick={close}>
              Zostań przy zmianach
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11 px-4"
              onClick={() => {
                close()
                discard()
              }}
            >
              Odrzuć moje zmiany
            </Button>
          </>
        }
      >
        <p>Twoje niezapisane poprawki znikną na stałe.</p>
      </Dialog>
    </>
  )
}

function Panel({ message: { tone, icon, title, text }, isAlert }: { message: Message; isAlert: boolean }) {
  const sign = icon === 'spinner' ? 'warn' : (icon ?? icons[tone])
  return (
    <div role={isAlert ? 'alert' : 'status'} className={`border-y ${colors[tone]}`}>
      <div className="mx-auto flex max-w-3xl items-start gap-3 px-6 py-3">
        {sign && <Icon name={sign} />}
        <div className="min-w-0 wrap-anywhere">
          <p className="font-semibold">{title}</p>
          <p className="text-foreground">{text}</p>
        </div>
      </div>
    </div>
  )
}

function Bar({ message: { tone, icon, line }, blocked, children }: { message: Message; blocked: string | false; children: ReactNode }) {
  const sign = icon ?? icons[tone]
  return (
    <div className="mx-auto flex min-h-16 max-w-3xl items-center justify-between gap-4 px-6 py-2.5">
      <p role="status" className={`flex min-w-0 items-center gap-2 bg-transparent! ${colors[tone]}`}>
        {sign && <Icon name={sign} />}
        {blocked || line}
      </p>
      <div className="flex shrink-0 items-center gap-2.5">{children}</div>
    </div>
  )
}

const canSend = ({ status, sendsUnchanged }: { status: Status; sendsUnchanged: boolean }, isBlocked: boolean) =>
  status === 'unknown' || status === 'clash' || (!locked.has(status) && !isBlocked && (discardable.has(status) || (sendsUnchanged && status !== 'saved')))

export function SaveForm<Doc, V extends Values>({ form, texts, blocked = false, amount, children }: SaveFormProps<Doc, V>) {
  const id = useId()
  const [choice, setChoice] = useState<'auto' | 'open' | 'closed'>('auto')
  const { doc, values, status, refusal, change } = form
  const isLocked = locked.has(status)
  const submit = texts.submit ?? `Zapisz ${texts.what}`
  const message = messages[status]({ form, texts, amount, submit, once: texts.once ?? 'nic nie zapisze się drugi raz' })
  const isReady = canSend(form, Boolean(blocked))

  const field: Field<keyof V & string> = (name, control, { hint, error } = {}) => (
    <div className="grid content-start gap-2">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <Label htmlFor={`${id}${name}`}>{texts.labels[name]}</Label>
        <div id={`${id}${name}-badge`}>
          <FieldBadge form={form} name={name} />
        </div>
      </div>
      {control({
        id: `${id}${name}`,
        value: values?.[name] ?? '',
        onChange: (event) => change(name, event.target.value),
        'aria-describedby': `${id}${name}-help ${id}${name}-badge`,
        'aria-invalid': Boolean(error),
      })}
      <p id={`${id}${name}-help`} className={`text-sm ${error ? 'text-destructive' : 'text-muted-foreground'}`}>
        {error || hint}
      </p>
    </div>
  )

  return (
    <form
      className="flex min-h-dvh flex-col"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!isReady) return
        setChoice(status === 'clash' ? 'open' : 'auto')
        if (status !== 'clash') form.submit()
      }}
    >
      <main className="mx-auto w-full max-w-3xl flex-1 p-6">
        <Card>
          <CardHeader>
            <CardTitle>
              <h1>{texts.title}</h1>
            </CardTitle>
            {(status === 'unknown' || status === 'checking') && (
              <CardAction>
                <Badge tone="warn" icon="clock">
                  Pola zablokowane do sprawdzenia
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {doc === undefined || values === undefined ? (
              <NotLoaded problem={form.problem} reload={form.reload} hasDraft={form.draft !== null} />
            ) : (
              <fieldset disabled={isLocked} className="grid gap-6">
                {children({ doc, field })}
              </fieldset>
            )}
          </CardContent>
        </Card>
      </main>
      {values && (
        <div data-slot="save-bar" className="sticky bottom-0 z-10 border-t bg-background shadow-[0_-4px_16px_rgb(0_0_0/5%)]">
          {message.title && <Panel message={message} isAlert={status !== 'restored' && status !== 'corrected'} />}
          <Bar message={message} blocked={!isLocked && !settled.has(status) && blocked}>
            {discardable.has(status) && <DiscardButton discard={form.discard} />}
            <Button type="submit" focusableWhenDisabled disabled={!isReady} className="h-11 min-w-43 px-4 aria-disabled:pointer-events-none aria-disabled:opacity-50">
              {message.action ?? submit}
            </Button>
          </Bar>
        </div>
      )}
      <ClashDialog form={form} labels={texts.labels} show={setChoice} open={status === 'clash' && (choice === 'open' || (choice === 'auto' && refusal?.code === 'CHANGED'))} />
    </form>
  )
}
