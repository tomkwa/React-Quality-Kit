import { Button } from '@/components/ui/button'
import type { Form } from '@/queries/useSave'
import { colors, Sign } from './SaveMessage'
import { messageOf, problemOf, type SaveTexts, type State } from './saveMessages'

type ActionTexts = Pick<SaveTexts, 'title' | 'what' | 'once' | 'refusals'> & { submit: string; done: string; undo?: string }
type Message = ReturnType<typeof messageOf>
type Said = Pick<Message, 'tone' | 'line'> & Partial<Message>

function Notice({ tone, icon, role = 'alert', title, text, line }: Said) {
  return (
    <div className="flex h-18 w-full shrink-0 items-center @xl:w-auto @xl:min-w-0 @xl:flex-1 @xl:shrink @xl:justify-end">
      <p role={title ? role : 'status'} className={`max-h-full overflow-y-auto rounded-md px-2 py-1 text-[0.8125rem] leading-4 wrap-anywhere [&_svg]:mr-1.5 [&_svg]:inline [&_svg]:size-4 ${colors[tone]}`}>
        <Sign tone={tone} icon={icon} />
        {title && <strong>{title}. </strong>}
        {title ? text : line}
      </p>
    </div>
  )
}

function saidOf({ values, isLocked, problem, status }: State, texts: ActionTexts, blocked: string | false, message: Message): Said {
  if (values === undefined && !isLocked) return { tone: 'quiet', line: problemOf(problem, texts) }
  return status === 'clean' ? { tone: 'quiet', line: blocked || '' } : message
}

type PlaceProps = { label: string; labels: string[]; isReady: boolean; isState?: boolean; press: () => void }

function Place({ label, labels, isReady, isState = false, press }: PlaceProps) {
  return (
    <Button
      type="button"
      variant={isState ? 'ghost' : 'outline'}
      focusableWhenDisabled
      disabled={!isReady}
      onClick={press}
      className={`h-11 px-3 aria-disabled:pointer-events-none ${isState ? 'text-green-900' : 'aria-disabled:opacity-50'}`}
    >
      <span className="grid">
        {[...labels, 'Zapisywanie…', 'Sprawdzanie…', 'Sprawdź i dokończ'].map((text) => (
          <span key={text} className={`col-start-1 row-start-1 ${text === label ? '' : 'invisible'}`}>
            {text}
          </span>
        ))}
      </span>
    </Button>
  )
}

export function SaveButton<Doc, V extends { done: string }>({ form, texts, blocked = false }: { form: Form<Doc, V>; texts: ActionTexts; blocked?: string | false }) {
  const { isLocked, values, latest, draft, statusAsPart: status } = form
  const part: State = { ...form, status }
  const message = messageOf({ form: part, texts: { ...texts, labels: {} }, amount: undefined })
  const isDone = latest.done === 'yes'
  const isUndoing = isLocked && draft?.sent?.values.done !== 'yes'
  const placeOf = (isUndo: boolean, label: string) => {
    const isBusy = isLocked && isUndoing === isUndo
    const isPossible = values !== undefined && isDone === isUndo && (isUndo || !blocked)
    return {
      label: isBusy ? message.action : label,
      isReady: isLocked ? isBusy && status === 'unknown' : isPossible,
      press: () => form.submit({ chosen: { done: isUndo ? 'no' : 'yes' }, isPart: true }),
    }
  }
  return (
    <div role="group" aria-label={texts.title} data-slot="save-button" className="@container min-w-0 flex-1">
      <p className="hidden font-medium in-data-[slot=dialog]:block">{texts.title}</p>
      <div className="flex flex-col-reverse items-end gap-2 @xl:flex-row @xl:items-center">
        <Notice {...saidOf(part, texts, !isDone && blocked, message)} />
        <div className="flex shrink-0 gap-2">
          <Place {...placeOf(false, isDone ? texts.done : texts.submit)} labels={[texts.submit, texts.done]} isState={isDone && !isLocked} />
          {texts.undo && <Place {...placeOf(true, texts.undo)} labels={[texts.undo]} />}
        </div>
      </div>
    </div>
  )
}
