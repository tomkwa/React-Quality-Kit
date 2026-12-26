import { useState } from 'react'
import { useMutation, useMutationState, useQuery, useQueryClient, type MutationState } from '@tanstack/react-query'
import { compare, edit, isNotSaved, merge, pick, statusOf, trim, type Draft, type Refusal, type Status, type Values } from '@/domain/draft'
import { isOnlyHere, readDraft, useDraft, writeDraft } from '@/integrations/drafts'
import { answer, ApiError } from './api'

type Answer<Doc> = Promise<{ data?: Doc }>
type SaveId = { 'Idempotency-Key': string }
type Common<Doc> = { document: string; action: string; load: (signal: AbortSignal) => Answer<Doc> }

type Change<Doc, V> = Common<Doc> & {
  creates?: false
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
  problem: 'loading' | 'missing' | 'failed'
  reload: () => void
  status: Status
  refusal: Refusal | null
  isLoggedOut: boolean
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

const missingAsNull = (error: unknown) => {
  if (error instanceof ApiError && error.status === 404) return null
  throw error
}
const isTransient = (error: Error) => !(error instanceof ApiError) || error.status >= 500
const refusalOf = (error: Error | null, attempt: { mine: Values; repeated: boolean } | undefined) =>
  error instanceof ApiError && attempt && isNotSaved(error, attempt.repeated) ? { status: error.status, code: error.code, mine: attempt.mine } : null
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
  if (save.creates) return { version, problem, doc: doc && null, existing: doc, fields: doc === undefined ? undefined : save.fields() } as const
  return { version, problem, doc, existing: null, fields: doc ? save.fields(doc) : undefined } as const
}

function useAttempt<Doc extends { version: string }, V extends Values>(save: Change<Doc, V> | Create<Doc, V>, name: string, queryKey: string[], version: string | null) {
  const client = useQueryClient()
  const mutationKey = ['save', name]
  const last = useMutationState<MutationState<Doc, Error, Attempt<V>>>({ filters: { mutationKey } }).at(-1)
  const isWaiting = (id: string) => readDraft(name)?.sent?.id === id

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ version, id, values }: Attempt<V>) => {
      const header = { 'Idempotency-Key': id }
      return answer(save.creates ? save.send(values, header) : save.send(values, { ...header, 'If-Match': `"${version}"` }))
    },
    onSuccess: async (saved, { id }) => {
      await client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, saved)
      if (isWaiting(id)) writeDraft(name, null)
      client.invalidateQueries().catch(reportError)
    },
    onError: async (error, sent) => {
      if (!refusalOf(error, sent)) return
      const stored = readDraft(name)
      if (stored && isWaiting(sent.id)) writeDraft(name, Object.keys(sent.mine).length > 0 ? { ...stored, sent: null } : null)
      await client.invalidateQueries({ queryKey })
    },
  })
  const { status, variables: attempt, error = null, data, submittedAt = 0 } = last ?? {}
  return {
    isRepeated: attempt?.repeated === true,
    isSaving: status === 'pending',
    isSaved: status === 'success' && data?.version === version,
    savedAt: submittedAt,
    refusal: refusalOf(error, attempt),
    isLoggedOut: error instanceof ApiError && error.status === 401,
    isBusy: () => client.isMutating({ mutationKey }) > 0,
    start: mutate,
    forget: () => {
      const cache = client.getMutationCache()
      for (const old of cache.findAll({ mutationKey })) cache.remove(old)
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
  const { existing, version, fields, ...shown } = useDocument(save, queryKey)
  const { isBusy, start, forget, ...outcome } = useAttempt(save, name, queryKey, version)
  const draft = useDraft(name, (stored) => (fields ? trim(stored, existing ? nothing : fields) : stored))
  const latest = fields ?? nothing
  const { mine, base, sent } = draft ?? { mine: nothing, base: latest, sent: null }
  const { own, clashes, others } = compare({ base, mine }, latest)

  const reload = () => {
    client.invalidateQueries({ queryKey }).catch(reportError)
  }
  const discard = () => {
    writeDraft(name, null)
    forget()
    setDiscarded(name)
    reload()
  }
  const send = (chosen: Values) => {
    if (!fields || isBusy()) return
    const waiting = readDraft(name)
    const next = waiting?.sent
      ? { ...waiting, sent: waiting.sent }
      : { version, base: fields, mine: chosen, sent: { id: crypto.randomUUID(), values: merge(fields, chosen) }, at: Date.now() }
    writeDraft(name, next)
    setDiscarded('')
    start({ version: next.version, id: next.sent.id, values: merge(fields, next.sent.values), mine: next.mine, repeated: Boolean(waiting?.sent) })
  }

  return {
    name,
    ...shown,
    ...outcome,
    created: sent || outcome.isSaving ? null : (existing ?? null),
    values: fields && merge(fields, sent ? sent.values : mine),
    reload,
    status: statusOf({ ...outcome, draft, version, fields: latest, isDiscarded: discarded === name, openedAt }),
    sendsUnchanged: save.creates === true || Object.keys(latest).length === 0,
    openedAt,
    draft,
    isOnlyHere: isOnlyHere(name),
    latest,
    own,
    clashes,
    others,
    change: (field, value) => {
      const now = readDraft(name)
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
