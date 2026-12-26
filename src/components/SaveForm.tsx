import { useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import { Label } from '@/components/ui/label'
import type { Values } from '@/domain/draft'
import type { Form } from '@/queries/useSave'
import { Action, colors, Sign } from './SaveMessage'
import { changeOf, labelOf, messageOf, problemOf, shown, type SaveTexts, type State } from './saveMessages'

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
type Part = { form: State; texts: SaveTexts }

function NotLoaded({ form: { problem, draft, reload }, texts }: Part) {
  const typed = problem === 'loading' ? [] : Object.entries(draft?.mine ?? {})
  return (
    <div className="grid justify-items-start gap-4">
      <p role={problem === 'missing' || problem === 'failed' ? 'alert' : 'status'}>{problemOf(problem, texts)}</p>
      {typed.length > 0 && <p>Twoje wpisy są tutaj, możesz je skopiować:</p>}
      {typed.map(([name, value]) => (
        <dl key={name} className="w-full">
          <dt className="text-sm font-medium">{labelOf(texts, name)}</dt>
          <dd className="wrap-anywhere whitespace-pre-wrap">{shown(texts, name, value)}</dd>
        </dl>
      ))}
      {problem !== 'loading' && <Action onClick={reload}>Wczytaj ponownie</Action>}
    </div>
  )
}

type Note = { tone: 'warn' | 'info'; icon: 'clock' | 'info' | 'lock'; text: string }

const Badge = ({ tone, icon, text }: Note) => (
  <span className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[0.8125rem] in-data-[slot=save-part]:block in-data-[slot=save-part]:truncate in-data-[slot=save-part]:[&_svg]:mr-1.5 in-data-[slot=save-part]:[&_svg]:inline ${colors[tone]}`}>
    <Icon name={icon} />
    {text}
  </span>
)

const fieldColors = {
  warn: '[&_:is(input,textarea,select)]:border-amber-300 [&_:is(input,textarea,select)]:bg-amber-50/50',
  info: '[&_:is(input,textarea,select)]:border-sky-300 [&_:is(input,textarea,select)]:bg-sky-50/50',
}

function noteOf({ form, texts }: Part, name: string): Note | null {
  const { status, own, others } = form
  if (status === 'other' && others.includes(name)) return { tone: 'info', icon: 'info', text: `Zmienił ktoś inny${changeOf(form, texts, name)}` }
  if (!own.includes(name) || (status !== 'other' && status !== 'restored')) return null
  return { tone: 'warn', icon: 'clock', text: status === 'other' ? 'Twoja zmiana — jeszcze niezapisana' : 'Niezapisana zmiana' }
}

type Option = { title: string; value: string; meta: string; isChosen: boolean; choose: () => void }

function Choice({ label, before, options }: { label: string; before: string; options: Option[] }) {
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

type ClashDialogProps = Part & { blocked: string | false; close: () => void; theirs: string[]; setTheirs: (names: string[]) => void; choose: (seen: State) => void }

function ClashDialog({ form, texts, blocked, close, theirs, setTheirs, choose }: ClashDialogProps) {
  const [seen] = useState(form)
  const { draft, latest, own, clashes } = seen
  const isBlocked = Boolean(blocked) && own.some((name) => !theirs.includes(name))
  return (
    <Dialog
      open
      onClose={close}
      title="Ktoś zmienił to samo pole"
      footer={
        <>
          <Action onClick={close}>Wróć do formularza</Action>
          <Action variant="default" disabled={isBlocked} onClick={() => choose(seen)}>
            Zapisz wybraną wartość
          </Action>
        </>
      }
    >
      <p>Wybierz, co ma zostać.</p>
      {clashes.map((name) => {
        const isTheirs = theirs.includes(name)
        const rest = theirs.filter((other) => other !== name)
        const mine = { title: 'Zostaw moją wartość', value: shown(texts, name, draft?.mine[name]), meta: 'Twoja zmiana', isChosen: !isTheirs, choose: () => setTheirs(rest) }
        const saved = { title: 'Użyj zapisanej wartości', value: shown(texts, name, latest[name]), meta: 'Zapisał ktoś inny', isChosen: isTheirs, choose: () => setTheirs([...rest, name]) }
        return <Choice key={name} label={labelOf(texts, name)} before={shown(texts, name, draft?.base[name])} options={[mine, saved]} />
      })}
      {isBlocked && <p role="alert" className="text-destructive">{blocked}</p>}
    </Dialog>
  )
}

function DiscardButton({ discard }: { discard: () => void }) {
  const [isAsking, setIsAsking] = useState(false)
  const close = () => setIsAsking(false)
  const confirm = () => {
    close()
    discard()
  }
  return (
    <>
      <Action onClick={() => setIsAsking(true)}>Odrzuć moje zmiany</Action>
      <Dialog
        open={isAsking}
        onClose={close}
        title="Odrzucić niezapisane zmiany?"
        footer={
          <>
            <Action onClick={close}>Zostań przy zmianach</Action>
            <Action variant="destructive" onClick={confirm}>
              Odrzuć moje zmiany
            </Action>
          </>
        }
      >
        <p>Twoje niezapisane poprawki znikną na stałe.</p>
      </Dialog>
    </>
  )
}

function FieldRow({ id, label, note, help: { hint, error, isGroup }, children }: { id: string; label: string; note: Note | null; help: Help; children: ReactNode }) {
  return (
    <div className={`grid content-start gap-2 ${note ? fieldColors[note.tone] : ''}`}>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2 in-data-[slot=save-part]:flex-nowrap">
        <Label id={`${id}-label`} htmlFor={isGroup ? undefined : id}>
          {label}
        </Label>
        <div id={`${id}-note`} className="min-w-0">{note && <Badge {...note} />}</div>
      </div>
      {children}
      <p id={`${id}-help`} className={`text-sm in-data-[slot=save-part]:min-h-5 ${error ? 'text-destructive' : 'text-muted-foreground'}`}>
        {error || hint}
      </p>
    </div>
  )
}

const canAct = ({ values, isLocked, problem }: State) => values !== undefined || (isLocked && problem !== 'loading')
const hasOwnChanges = ({ draft, isLocked, status }: State) => draft !== null && !isLocked && status !== 'clash'

function canSend(form: State, isBlocked: boolean) {
  if (form.status === 'unknown' || form.status === 'clash') return true
  return !form.isLocked && !isBlocked && (hasOwnChanges(form) || form.sendsUnchanged)
}

const takeClick = (event: MouseEvent<HTMLElement>) => {
  if (event.detail > 1) event.preventDefault()
  if (event.detail > 0) event.currentTarget.focus()
}

const frames = {
  page: {
    Title: 'h1',
    form: 'flex min-h-dvh flex-col',
    slot: 'save-bar',
    bar: 'sticky bottom-0 z-10 border-t bg-background shadow-[0_-4px_16px_rgb(0_0_0/5%)]',
    panel: 'border-y',
    message: 'mx-auto max-w-3xl px-6 py-3',
    row: 'mx-auto flex min-h-16 max-w-3xl items-center justify-between gap-4 px-6 py-2.5',
    buttons: 'items-center',
  },
  part: {
    Title: 'h2',
    form: '@container min-w-0',
    slot: 'save-part-bar',
    bar: 'mx-(--card-spacing) grid grid-rows-[5.5rem_1.25rem_auto] gap-y-1 border-t pt-3 @xl:grid-cols-[1fr_auto] @xl:grid-rows-[5.5rem_1.25rem] @xl:gap-x-4',
    panel: 'max-h-full self-end overflow-y-auto rounded-md border',
    message: 'px-3 py-1.5',
    row: 'contents',
    buttons: 'justify-end @xl:col-start-2 @xl:row-span-2 @xl:row-start-1 @xl:flex-col',
  },
} as const
type Frame = keyof typeof frames

function Panel({ message: { tone, icon, role = 'alert', title, text }, frame }: { message: ReturnType<typeof messageOf>; frame: Frame }) {
  return (
    <div role={role} className={`${frames[frame].panel} ${colors[tone]}`}>
      <div className={`flex items-start gap-3 ${frames[frame].message}`}>
        <Sign tone={tone} icon={icon === 'spinner' ? 'warn' : icon} />
        <div className="min-w-0 wrap-anywhere">
          <p className="font-semibold">{title}</p>
          <p className="text-foreground">{text}</p>
        </div>
      </div>
    </div>
  )
}

function Dock({ form, texts, blocked, amount, isReady, frame }: Part & { blocked: string | false; amount: string | undefined; isReady: boolean; frame: Frame }) {
  const message = messageOf({ form, texts, amount })
  const { slot, bar, row, buttons } = frames[frame]
  const isSettled = form.isLocked || form.status === 'saved' || form.status === 'discarded'
  return (
    <div data-slot={slot} className={bar}>
      {message.title ? <Panel message={message} frame={frame} /> : frame === 'part' && <div />}
      <div className={row}>
        <p role="status" className={`flex min-w-0 items-center gap-2 bg-transparent! ${colors[message.tone]}`}>
          <Sign {...message} />
          {(!isSettled && blocked) || message.line}
        </p>
        <div className={`flex shrink-0 gap-2.5 ${buttons}`}>
          {hasOwnChanges(form) && <DiscardButton discard={form.discard} />}
          <Button type="submit" focusableWhenDisabled disabled={!isReady} onClick={takeClick} className="h-11 min-w-43 px-4 aria-disabled:pointer-events-none aria-disabled:opacity-50">
            {message.action}
          </Button>
        </div>
      </div>
    </div>
  )
}

export const SaveForm = <Doc, V extends Values>(props: SaveFormProps<Doc, V>) => <DocumentForm key={props.form.name} frame="page" {...props} />
export const SaveSection = <Doc, V extends Values>({ form, ...props }: SaveFormProps<Doc, V>) => (
  <DocumentForm key={form.name} frame="part" form={{ ...form, status: form.statusAsPart }} {...props} />
)

type FieldsProps<Doc, V extends Values> = Pick<SaveFormProps<Doc, V>, 'form' | 'texts' | 'children'> & { formId: string; change: Form<Doc, V>['change'] }

function Fields<Doc, V extends Values>({ form, texts, children, formId, change }: FieldsProps<Doc, V>) {
  const { doc, values } = form
  if (doc === undefined || values === undefined) return <NotLoaded form={form} texts={texts} />
  const field: Field<keyof V & string> = (name, control, help = {}) => {
    const id = `${formId}${name}`
    const set = (value: string) => change(name, value)
    const describedBy = `${id}-help ${id}-note`
    return (
      <FieldRow id={id} label={texts.labels[name]} note={noteOf({ form, texts }, name)} help={help}>
        {control(
          { id, value: values[name] ?? '', onChange: (event) => set(event.target.value), 'aria-labelledby': `${id}-label`, 'aria-describedby': describedBy, 'aria-invalid': Boolean(help.error) },
          set,
        )}
      </FieldRow>
    )
  }
  return (
    <fieldset disabled={form.isLocked} className="grid gap-6">
      {children({ doc, field })}
    </fieldset>
  )
}

function DocumentForm<Doc, V extends Values>({ form, texts, blocked = false, amount, children, frame }: SaveFormProps<Doc, V> & { frame: Frame }) {
  const formId = useId()
  const place = useRef<HTMLFormElement>(null)
  const [isChoosing, setIsChoosing] = useState(false)
  const [theirs, setTheirs] = useState<string[]>([])
  const { status } = form
  const { Title } = frames[frame]
  const isPart = frame === 'part'
  const ask = () => {
    const { activeElement, body } = document
    if (activeElement === null || activeElement === body || place.current?.contains(activeElement)) setIsChoosing(true)
  }
  const how = { isPart, ask }

  const close = () => setIsChoosing(false)
  const change: typeof form.change = (name, value) => {
    setTheirs(theirs.filter((other) => other !== name))
    form.change(name, value)
  }
  const choose = (seen: State) => {
    close()
    setTheirs([])
    seen.choose(theirs, how)
  }
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (status === 'clash') return setIsChoosing(true)
    setTheirs([])
    form.submit(how)
  }

  const dock = canAct(form) && <Dock form={form} texts={texts} blocked={blocked} amount={amount} isReady={canSend(form, Boolean(blocked))} frame={frame} />
  const card = (
    <Card>
      <CardHeader>
        <CardTitle>
          <Title id={formId}>{texts.title}</Title>
        </CardTitle>
        <CardAction>{form.isLocked && status !== 'saving' && <Badge tone="warn" icon="lock" text="Pola zablokowane do sprawdzenia" />}</CardAction>
      </CardHeader>
      <CardContent>
        <Fields form={form} texts={texts} formId={formId} change={change}>
          {children}
        </Fields>
      </CardContent>
      {isPart && dock}
    </Card>
  )
  return (
    <form ref={place} data-slot={`save-${frame}`} aria-labelledby={formId} className={frames[frame].form} noValidate onSubmit={save}>
      {isPart ? card : <main className="mx-auto w-full max-w-3xl flex-1 p-6">{card}</main>}
      {!isPart && dock}
      {isChoosing && status === 'clash' && <ClashDialog form={form} texts={texts} blocked={blocked} close={close} theirs={theirs} setTheirs={setTheirs} choose={choose} />}
    </form>
  )
}
