import { hasReason, type Refusal, type Status, type Values } from '@/domain/draft'
import { dayAndTime, timeOf } from '@/domain/time'
import type { Form } from '@/queries/useSave'

export type SaveTexts<Field extends string = string> = {
  title: string
  what: string
  labels: Record<Field, string>
  show?: Partial<Record<Field, (value: string) => string>>
  submit?: string
  once?: string
  refusals?: Record<string, string>
}

export type State = Omit<Form<unknown, Values>, 'change'>
type About = { form: State; texts: SaveTexts; amount: string | undefined; submit: string; once: string }
type Tone = 'quiet' | 'good' | 'warn' | 'info' | 'error'
type Message = { tone: Tone; line: string; icon?: 'check' | 'clock' | 'spinner'; role?: 'status' | 'alert'; title?: string; text?: string; action?: string }

const isShort = (text: string) => text.length <= 40 && !text.includes('\n')

export const shown = ({ show }: SaveTexts, field: string, value = '') => (show?.[field] ? show[field](value) : value) || 'puste'

export function changeOf({ draft, latest }: State, texts: SaveTexts, field: string) {
  const [before, now] = [shown(texts, field, draft?.base[field]), shown(texts, field, latest[field])]
  return isShort(before) && isShort(now) ? `: ${before} → ${now}` : ''
}

export const labelOf = ({ labels }: SaveTexts, field: string) => labels[field] ?? field

const problems = {
  loading: () => 'Wczytuję…',
  missing: () => 'Nie ma tu nic do pokazania. Ktoś mógł to usunąć albo adres jest niepełny.',
  failed: () => 'Nie udało się wczytać danych.',
  gone: (what: string) => `Zapisano ${what}, ale tego już nie ma.`,
}
export const problemOf = (problem: State['problem'], { what }: Pick<SaveTexts, 'what'>) => problems[problem](what)

const reasons: Record<number, string> = {
  401: 'Jeszcze nie zapisano. Dane są na ekranie — zaloguj się, żeby dokończyć.',
  403: 'Nie masz prawa tego zapisać. Twoje wpisy zostały na ekranie.',
  412: 'Dane zmieniły się, odkąd je widzisz. Sprawdź je i zapisz ponownie.',
  413: 'Wpisano za dużo naraz. Skróć treść i zapisz ponownie.',
  415: 'Nie udało się przyjąć tych danych. Odśwież stronę, Twoje wpisy wrócą, i zapisz ponownie.',
  429: 'Za dużo prób naraz. Odczekaj chwilę i zapisz ponownie.',
}

const reasonOf = ({ status, code }: Refusal, { refusals }: SaveTexts) =>
  refusals?.[code] ?? reasons[status] ?? 'Dane zostały na ekranie. Popraw je i zapisz ponownie.'

const refused = ({ form: { refusal }, texts }: About): Message => ({
  tone: 'error',
  title: refusal?.status === 401 ? 'Wygasło logowanie' : 'Nie można zapisać',
  text: refusal ? reasonOf(refusal, texts) : '',
  line: refusal?.status === 401 ? 'Dane zostały · wymagane logowanie' : 'Nie zapisano',
})

function others({ form, texts }: About): Message {
  const list = form.others.map((field) => labelOf(texts, field) + changeOf(form, texts, field))
  return {
    tone: 'info',
    title: list.length > 0 ? 'Ktoś zmienił inne pole' : 'Dane zmieniły się w międzyczasie',
    text: `${list.length > 0 ? `${list.join(', ')}. ` : 'Na ekranie widzisz już aktualne. '}Twoja zmiana nie jest jeszcze zapisana — kliknij „Zapisz moją zmianę”.`,
    line: 'Sprawdź dane i zapisz swoją zmianę',
    action: 'Zapisz moją zmianę',
  }
}

const obstacles: Record<number, string> = {
  401: 'Wygasło logowanie. Zaloguj się i kliknij',
  403: 'Nie masz teraz prawa tego sprawdzić. Poproś o dostęp i kliknij',
}

const onlyHere = 'Nie odświeżaj ani nie zamykaj tej karty: przeglądarka nie może tego zapamiętać.'

const messages: Record<Status, (about: About) => Message> = {
  clean: () => ({ tone: 'quiet', line: 'Brak niezapisanych zmian' }),
  discarded: () => ({ tone: 'quiet', line: 'Odrzucono zmiany. Widzisz aktualne dane.' }),
  edited: ({ form, amount }) => ({
    tone: 'warn',
    line: form.isOnlyHere ? `${amount ?? 'Niezapisane'} · nie zamykaj tej karty` : amount ? `${amount} · niezapisane` : 'Masz niezapisane zmiany',
  }),
  restored: ({ form: { draft, openedAt } }) => {
    const when = dayAndTime(draft?.at ?? openedAt, openedAt)
    return {
      tone: 'warn',
      icon: 'clock',
      role: 'status',
      title: 'Przywróciliśmy niezapisane zmiany',
      text: `To Twoje wpisy z ${when}. Nie są jeszcze zapisane — zapisz je albo odrzuć.`,
      line: `Niezapisane zmiany · ${when}`,
    }
  },
  saving: ({ texts }) => ({ tone: 'quiet', icon: 'spinner', line: `Zapisuję ${texts.what}… Nie zamykaj strony.`, action: 'Zapisywanie…' }),
  checking: ({ texts, once }) => ({
    tone: 'warn',
    icon: 'spinner',
    title: `Nie wiemy, czy udało się zapisać ${texts.what}`,
    text: `Sprawdzamy — ${once}.`,
    line: `Sprawdzam ${texts.what}…`,
    action: 'Sprawdzanie…',
  }),
  unknown: ({ form, texts, amount, once }) => ({
    tone: 'warn',
    title: `Nie wiemy, czy udało się zapisać ${texts.what}`,
    text: `${obstacles[form.failure ?? 0] ?? 'Nie dostaliśmy odpowiedzi. Kliknij'} „Sprawdź i dokończ” — ${once}.`,
    line: amount ? `Brak potwierdzenia · ${amount}` : 'Brak potwierdzenia',
    action: 'Sprawdź i dokończ',
  }),
  saved: ({ form, texts }) => ({
    tone: 'good',
    icon: 'check',
    line: `Zapisano ${texts.what} · ${timeOf(form.savedAt)}.${form.isRepeated ? ' Tylko raz.' : ''}`,
  }),
  refused,
  taken: () => ({ tone: 'info', role: 'status', title: 'Ktoś inny już to zrobił', text: 'Widzisz już aktualny stan. Nic więcej nie trzeba robić.', line: 'Ktoś inny już to zrobił' }),
  corrected: ({ submit }) => ({
    tone: 'info',
    icon: 'check',
    role: 'status',
    title: 'Poprawione, zapisz ponownie',
    text: `Kliknij „${submit}”, żeby dokończyć.`,
    line: 'Zmiany czekają na zapis',
  }),
  other: others,
  clash: ({ form, texts }) => ({
    tone: 'warn',
    title: 'Zapis wstrzymany — wybierz wartość',
    text: `Ktoś zmienił to samo pole: ${form.clashes.map((field) => labelOf(texts, field)).join(', ')}. Twoja zmiana nie jest zapisana.`,
    line: 'Zapis wstrzymany — wymagany wybór',
    action: 'Wybierz wartość',
  }),
}

export function messageOf({ form, texts, amount }: Pick<About, 'form' | 'texts' | 'amount'>) {
  const { submit = `Zapisz ${texts.what}`, once = 'nic nie zapisze się drugi raz' } = texts
  const { status, refusal, isOnlyHere } = form
  const message = { action: submit, ...messages[status]({ form, texts, amount, submit, once }) }
  const text = [(status === 'other' || status === 'clash') && hasReason(refusal) && reasonOf(refusal, texts), message.text, isOnlyHere && onlyHere].filter(Boolean).join(' ')
  return { ...message, text }
}
