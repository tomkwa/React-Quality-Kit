import { useState } from 'react'
import { useMutation, useMutationState, useQuery, useQueryClient, type MutationState } from '@tanstack/react-query'
import { compare, edit, isNotSaved, merge, pick, shownValues, statusOf, trim, type Draft, type Refusal, type Status, type Values } from '@/domain/draft'
import { isOnlyHere, readDraft, useDraft, writeDraft } from '@/integrations/drafts'
import { answer, ApiError } from './api'

type Answer<Doc> = Promise<{ data?: Doc }>
type SaveId = { 'Idempotency-Key': string }
type Common<Doc> = { document: string; action: string; load: (signal: AbortSignal) => Answer<Doc> }

type Change<Doc, V> = Common<Doc> & {
  creates?: false
  isAction?: boolean
  fields: (doc: Doc) => V
  send: (values: V, header: SaveId & { 'If-Match': string }) => Answer<Doc>
}
type Create<Doc, V> = Common<Doc> & {
  creates: true
  fields: () => V
  send: (values: V, header: SaveId) => Answer<Doc>
}

type Attempt<V> = { version: string | null; id: string; values: V; mine: Values; repeated: boolean }

export type Form<Doc, V extends Values> = {
  name: string
  doc: Doc | undefined
  values: V | undefined
  problem: 'loading' | 'missing' | 'failed' | 'gone'
  reload: () => void
  status: Status
  isLocked: boolean
  refusal: Refusal | null
  failure: number | null
  isRepeated: boolean
  sendsUnchanged: boolean
  openedAt: number
  savedAt: number
  draft: Draft | null
  isOnlyHere: boolean
  latest: Values
  own: string[]
  clashes: string[]
  others: string[]
  change: (field: keyof V & string, value: string) => void
  submit: () => void
  choose: (theirs: string[]) => void
  discard: () => void
}

const isApiError = (error: unknown, status: number) => error instanceof ApiError && error.status === status
const missingAsNull = (error: unknown) => {
  if (isApiError(error, 404)) return null
  throw error
}
const isTransient = (error: Error) => !(error instanceof ApiError) || error.status >= 500
const refusalOf = (error: Error | null, attempt: { mine: Values; repeated: boolean } | undefined) =>
  error instanceof ApiError && attempt && isNotSaved(error, attempt.repeated) ? { status: error.status, code: error.code, mine: attempt.mine } : null
const isWhole = <V extends Values>(values: Values, base: Values): values is V => Object.keys(base).every((field) => Object.hasOwn(values, field))
const nothing: Values = {}

function useDocument<Doc extends { version: string }, V>(save: Change<Doc, V> | Create<Doc, V>, queryKey: string[]) {
  const { load } = save
  const { data: doc, isPending } = useQuery({
    queryKey,
    queryFn: ({ signal }) => answer(load(signal)).catch(missingAsNull),
    retry: (count, error) => isTransient(error) && count < 3,
  })
  const problem = isPending ? 'loading' : doc === null ? 'missing' : 'failed'
  const version = doc ? doc.version : null
  if (save.creates) return { version, problem, doc: doc && null, existing: doc ?? null, fields: doc === undefined ? undefined : save.fields() } as const
  return { version, problem, doc, existing: null, fields: doc ? save.fields(doc) : undefined } as const
}

function useAttempt<Doc extends { version: string }, V extends Values>(save: Change<Doc, V> | Create<Doc, V>, name: string, queryKey: string[], version: string | null, fields: V | undefined) {
  const client = useQueryClient()
  const mutationKey = ['save', name]
  const last = useMutationState<MutationState<Doc, Error, Attempt<V>>>({ filters: { mutationKey } }).at(-1)

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ version, id, values }: Attempt<V>) => {
      const header = { 'Idempotency-Key': id }
      return answer(save.creates ? save.send(values, header) : save.send(values, { ...header, 'If-Match': `"${version}"` }))
    },
    onSuccess: async (saved, { id }) => {
      await client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, saved)
      if (readDraft(name)?.sent?.id === id) writeDraft(name, null)
      client.invalidateQueries().catch(reportError)
    },
    onError: async (error, sent) => {
      const isGone = isApiError(error, 410)
      if (!isGone && !refusalOf(error, sent)) return
      const stored = readDraft(name)
      const isKept = !isGone && Object.keys(sent.mine).length > 0
      if (stored?.sent?.id === sent.id) writeDraft(name, isKept ? { ...stored, sent: null } : null)
      if (isGone) client.setQueryData(queryKey, null)
      else await client.invalidateQueries({ queryKey })
    },
  })
  const isBusy = () => client.isMutating({ mutationKey }) > 0
  const send = (chosen: Values) => {
    if (isBusy()) return
    const waiting = readDraft(name)
    if (waiting?.sent) {
      const values = fields ? merge(fields, waiting.sent.values) : waiting.sent.values
      if (isWhole<V>(values, waiting.base)) mutate({ version: waiting.version, id: waiting.sent.id, values, mine: waiting.mine, repeated: true })
    } else if (fields) {
      const next = { id: crypto.randomUUID(), values: merge(fields, chosen) }
      writeDraft(name, { version, base: fields, mine: chosen, sent: next, at: Date.now() })
      mutate({ version, ...next, mine: chosen, repeated: false })
    }
  }

  const { status, variables: attempt, error = null, data, submittedAt = 0 } = last ?? {}
  return {
    isRepeated: attempt?.repeated === true,
    isSaving: status === 'pending',
    isSaved: status === 'success' && data?.version === version,
    savedAt: submittedAt,
    refusal: refusalOf(error, attempt),
    failure: error instanceof ApiError ? error.status : null,
    isBusy,
    send,
    forget: () => {
      const cache = client.getMutationCache()
      for (const old of cache.findAll({ mutationKey, predicate: ({ state }) => state.status !== 'pending' })) cache.remove(old)
    },
  }
}

export function useSave<Doc extends { version: string }, V extends Values>(save: Change<Doc, V>): Form<Doc, V>
export function useSave<Doc extends { version: string }, V extends Values>(save: Create<Doc, V>): Form<null, V> & { created: Doc | null }
export function useSave<Doc extends { version: string }, V extends Values>(
  save: Change<Doc, V> | Create<Doc, V>,
): Form<Doc | null, V> & { created: Doc | null } {
  const client = useQueryClient()
  const name = `${save.document}/${save.action}`
  const queryKey = ['document', save.document]
  const [openedAt] = useState(() => Date.now())
  const [discarded, setDiscarded] = useState('')
  const { existing, version, fields, problem, ...shown } = useDocument(save, queryKey)
  const { isBusy, send, forget, ...outcome } = useAttempt(save, name, queryKey, version, fields)
  const draft = useDraft(name, (stored) => (fields ? trim(stored, existing ? nothing : fields) : stored))
  const latest = fields ?? nothing
  const { mine, base } = draft ?? { mine: nothing, base: latest }
  const { own, clashes, others } = compare({ base, mine }, latest)
  const isLocked = outcome.isSaving || Boolean(draft?.sent)
  const isGone = outcome.failure === 410

  const reload = () => {
    forget()
    client.invalidateQueries({ queryKey }).catch(reportError)
  }
  const discard = () => {
    writeDraft(name, null)
    setDiscarded(name)
    reload()
  }
  return {
    name,
    ...shown,
    ...outcome,
    isLocked,
    created: isLocked ? null : existing,
    problem: isGone ? 'gone' : problem,
    values: fields && !isGone ? shownValues(fields, draft) : undefined,
    reload,
    status: statusOf({ ...outcome, draft, version, fields: latest, isDiscarded: discarded === name, openedAt }),
    sendsUnchanged: save.creates ? !outcome.isSaved : save.isAction === true,
    openedAt,
    draft,
    isOnlyHere: isOnlyHere(name),
    latest,
    own,
    clashes,
    others,
    change: (field, value) => {
      const now = readDraft(name)
      setDiscarded('')
      if (fields && !isBusy() && !now?.sent) writeDraft(name, edit(now, version, fields, field, value, Date.now()))
    },
    submit: () => send(pick(mine, own)),
    choose: (theirs) => {
      const chosen = own.filter((field) => !theirs.includes(field))
      if (chosen.length > 0) send(pick(mine, chosen))
      else discard()
    },
    discard,
  }
}
