import { useId, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import { Label } from '@/components/ui/label'
import type { Status, Values } from '@/domain/draft'
import type { Form } from '@/queries/useSave'
import { changeOf, labelOf, messageOf, shown, type SaveTexts } from './saveMessages'

type Control = {
  id: string
  value: string
  onChange: (event: { target: { value: string } }) => void
  'aria-labelledby': string
  'aria-describedby': string
  'aria-invalid': boolean
}
type Help = { hint?: string; error?: string | false; isGroup?: boolean }
type Field<Name> = (name: Name, control: (props: Control, set: (value: string) => void) => ReactNode, help?: Help) => ReactNode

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
const unsure = new Set<Status>(['checking', 'unknown'])
const calm = new Set<Status>(['restored', 'corrected'])
const keepsLine = new Set<Status>([...locked, 'saved', 'discarded'])
const discardable = new Set<Status>(['edited', 'restored', 'other', 'refused', 'corrected'])
const problems = {
  loading: 'Wczytuję…',
  missing: 'Nie ma tu nic do pokazania. Ktoś mógł to usunąć albo adres jest niepełny.',
  failed: 'Nie udało się wczytać danych.',
}

function NotLoaded({ form: { problem, draft, reload }, texts }: { form: Pick<Form<unknown, Values>, 'problem' | 'draft' | 'reload'>; texts: SaveTexts }) {
  if (problem === 'loading') return <p role="status">{problems.loading}</p>
  const typed = Object.entries(draft?.mine ?? {})
  return (
    <div className="grid justify-items-start gap-4">
      <p role={problem === 'gone' ? 'status' : 'alert'}>
        {problem === 'gone' ? `Zapisano ${texts.what}, ale tego już nie ma. Ktoś to potem usunął.` : problems[problem]}
      </p>
      {typed.length > 0 && <p>Twoje wpisy są tutaj, możesz je skopiować:</p>}
      {typed.map(([name, value]) => (
        <dl key={name} className="w-full">
          <dt className="text-sm font-medium">{labelOf(texts.labels, name)}</dt>
          <dd className="wrap-anywhere whitespace-pre-wrap">{shown(texts, name, value)}</dd>
        </dl>
      ))}
      <Button type="button" variant="outline" size="lg" onClick={reload}>
        Wczytaj ponownie
      </Button>
    </div>
  )
}

function Badge({ tone, icon, children }: { tone: 'warn' | 'info'; icon: 'clock' | 'info' | 'lock'; children: ReactNode }) {
  return (
    <span className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[0.8125rem] ${colors[tone]}`}>
      <Icon name={icon} />
      {children}
    </span>
  )
}

const fieldColors = {
  warn: '[&_:is(input,textarea,select)]:border-amber-300 [&_:is(input,textarea,select)]:bg-amber-50/50',
  info: '[&_:is(input,textarea,select)]:border-sky-300 [&_:is(input,textarea,select)]:bg-sky-50/50',
}

function noteOf(form: Pick<Form<unknown, Values>, 'status' | 'draft' | 'latest' | 'own' | 'others'>, texts: Pick<SaveTexts, 'show'>, name: string) {
  const { status, own, others } = form
  if (status === 'other' && others.includes(name)) {
    const change = changeOf(form, texts, name)
    return { tone: 'info', icon: 'info', text: change ? `Zmienił ktoś inny: ${change}` : 'Zmienił ktoś inny' } as const
  }
  if (!own.includes(name) || (status !== 'other' && status !== 'restored')) return null
  return { tone: 'warn', icon: 'clock', text: status === 'other' ? 'Twoja zmiana — jeszcze niezapisana' : 'Niezapisana zmiana' } as const
}

function Choice({ label, before, options }: { label: string; before: string; options: { title: string; value: string; meta: string; isChosen: boolean; choose: () => void }[] }) {
  const group = useId()
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 font-medium">{label}</legend>
      <p className="rounded-md border bg-muted px-3 py-2 text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">Wcześniej było: {before}</p>
      {options.map(({ title, value, meta, isChosen, choose }) => (
        <label
          key={title}
          className="grid min-h-22 cursor-pointer gap-1 rounded-lg border-2 px-4 py-3 has-checked:border-primary has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <span className="flex items-center justify-between gap-2 text-sm font-semibold">
            {title}
            <input type="radio" name={group} checked={isChosen} onChange={choose} className="size-5 accent-primary" />
          </span>
          <span className="text-lg wrap-anywhere whitespace-pre-wrap">{value}</span>
          <span className="text-[0.8125rem] text-muted-foreground">{meta}</span>
        </label>
      ))}
    </fieldset>
  )
}

type Choosing = 'auto' | 'open' | 'closed'
type Clash = Pick<Form<unknown, Values>, 'draft' | 'latest' | 'own' | 'clashes' | 'choose'>

const isAsked = ({ status, refusal }: Pick<Form<unknown, Values>, 'status' | 'refusal'>, choice: Choosing) =>
  status === 'clash' && (choice === 'open' || (choice === 'auto' && refusal?.code === 'CHANGED'))

type ClashDialogProps = { form: Clash; texts: SaveTexts; blocked: string | false; show: (next: Choosing) => void; theirs: string[]; setTheirs: (names: string[]) => void }

function ClashDialog({ form, texts, blocked, show, theirs, setTheirs }: ClashDialogProps) {
  const [{ draft, latest, own, clashes, choose }] = useState(form)
  const isBlocked = Boolean(blocked) && own.some((name) => !theirs.includes(name))
  const close = () => show('closed')
  return (
    <Dialog
      open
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
            disabled={isBlocked}
            onClick={() => {
              show('auto')
              setTheirs([])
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
            label={labelOf(texts.labels, name)}
            before={shown(texts, name, draft?.base[name])}
            options={[
              { title: 'Zostaw moją wartość', value: shown(texts, name, draft?.mine[name]), meta: 'Twoja zmiana', isChosen: !theirs.includes(name), choose: () => setTheirs(rest) },
              { title: 'Użyj zapisanej wartości', value: shown(texts, name, latest[name]), meta: 'Zapisał ktoś inny', isChosen: theirs.includes(name), choose: () => setTheirs([...rest, name]) },
            ]}
          />
        )
      })}
      {isBlocked && <p role="alert">{blocked}</p>}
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

type Message = ReturnType<typeof messageOf>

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

function FieldRow({ id, label, note, help: { hint, error, isGroup }, children }: { id: string; label: string; note: ReturnType<typeof noteOf>; help: Help; children: ReactNode }) {
  return (
    <div className={`grid content-start gap-2 ${note ? fieldColors[note.tone] : ''}`}>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <Label id={`${id}-label`} htmlFor={isGroup ? undefined : id}>
          {label}
        </Label>
        <div id={`${id}-note`}>
          {note && (
            <Badge tone={note.tone} icon={note.icon}>
              {note.text}
            </Badge>
          )}
        </div>
      </div>
      {children}
      <p id={`${id}-help`} className={`text-sm ${error ? 'text-destructive' : 'text-muted-foreground'}`}>
        {error || hint}
      </p>
    </div>
  )
}

function canSend({ status, sendsUnchanged }: { status: Status; sendsUnchanged: boolean }, isBlocked: boolean) {
  if (status === 'unknown' || status === 'clash') return true
  if (locked.has(status) || isBlocked) return false
  return discardable.has(status) || sendsUnchanged
}

type DockProps = Pick<SaveFormProps<unknown, Values>, 'blocked' | 'amount'> & { form: Omit<Form<unknown, Values>, 'change'>; texts: SaveTexts; isReady: boolean }

const ignoreSecondClick = (event: MouseEvent) => {
  if (event.detail > 1) event.preventDefault()
}

function Dock({ form, texts, blocked = false, amount, isReady }: DockProps) {
  const { status, draft, discard } = form
  const message = messageOf({ form, texts, amount })
  return (
    <div data-slot="save-bar" className="sticky bottom-0 z-10 border-t bg-background shadow-[0_-4px_16px_rgb(0_0_0/5%)]">
      {message.title && <Panel message={message} isAlert={!calm.has(status)} />}
      <Bar message={message} blocked={!keepsLine.has(status) && blocked}>
        {draft && discardable.has(status) && <DiscardButton discard={discard} />}
        <Button type="submit" focusableWhenDisabled disabled={!isReady} onClick={ignoreSecondClick} className="h-11 min-w-43 px-4 aria-disabled:pointer-events-none aria-disabled:opacity-50">
          {message.action}
        </Button>
      </Bar>
    </div>
  )
}

export function SaveForm<Doc, V extends Values>(props: SaveFormProps<Doc, V>) {
  return <DocumentForm key={props.form.name} {...props} />
}

function DocumentForm<Doc, V extends Values>({ form, texts, blocked = false, amount, children }: SaveFormProps<Doc, V>) {
  const id = useId()
  const [choice, setChoice] = useState<Choosing>('auto')
  const [theirs, setTheirs] = useState<string[]>([])
  const { doc, values, status, change } = form
  const isReady = canSend(form, Boolean(blocked))

  const fieldOf =
    (visible: V): Field<keyof V & string> =>
    (name, control, help = {}) => (
      <FieldRow id={`${id}${name}`} label={texts.labels[name]} note={noteOf(form, texts, name)} help={help}>
        {control(
          {
            id: `${id}${name}`,
            value: visible[name] ?? '',
            onChange: (event) => change(name, event.target.value),
            'aria-labelledby': `${id}${name}-label`,
            'aria-describedby': `${id}${name}-help ${id}${name}-note`,
            'aria-invalid': Boolean(help.error),
          },
          (value) => change(name, value),
        )}
      </FieldRow>
    )

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!isReady) return
    setChoice(status === 'clash' ? 'open' : 'auto')
    if (status !== 'clash') form.submit()
  }

  return (
    <form className="flex min-h-dvh flex-col" noValidate onSubmit={save}>
      <main className="mx-auto w-full max-w-3xl flex-1 p-6">
        <Card>
          <CardHeader>
            <CardTitle>
              <h1>{texts.title}</h1>
            </CardTitle>
            <CardAction>
              {unsure.has(status) && (
                <Badge tone="warn" icon="lock">
                  Pola zablokowane do sprawdzenia
                </Badge>
              )}
            </CardAction>
          </CardHeader>
          <CardContent>
            {doc === undefined || values === undefined ? (
              <NotLoaded form={form} texts={texts} />
            ) : (
              <fieldset disabled={locked.has(status)} className="grid gap-6">
                {children({ doc, field: fieldOf(values) })}
              </fieldset>
            )}
          </CardContent>
        </Card>
      </main>
      {(values || (form.draft?.sent && form.problem !== 'loading')) && <Dock form={form} texts={texts} blocked={blocked} amount={amount} isReady={isReady} />}
      {isAsked(form, choice) && <ClashDialog form={form} texts={texts} blocked={blocked} show={setChoice} theirs={theirs} setTheirs={setTheirs} />}
    </form>
  )
}
