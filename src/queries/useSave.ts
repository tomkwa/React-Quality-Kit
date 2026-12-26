import { useState } from 'react'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { compare, edit, isNotSaved, merge, statusOf, type Draft, type Refusal, type Status, type Values } from '@/domain/draft'
import { readDraft, useDraft, writeDraft } from '@/integrations/drafts'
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
const refusalOf = (error: Error | null, repeated = false) => (error instanceof ApiError && isNotSaved(error, repeated) ? error : null)
const pick = (values: Values, names: string[]) => Object.fromEntries(Object.entries(values).filter(([name]) => names.includes(name)))
const nothing: Values = {}

function useDocument<Doc, V>(save: Change<Doc, V> | Create<Doc, V>) {
  const { load } = save
  const queryKey = ['document', save.document]
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => answer(load(signal)).catch(missingAsNull),
    retry: (count, error) => isTransient(error) && count < 3,
  })
  const doc = query.data
  const problem = query.isPending ? 'loading' : doc === null ? 'missing' : 'failed'
  if (save.creates) return { queryKey, query, problem, doc, fields: doc === undefined ? undefined : save.fields() } as const
  return { queryKey, query, problem, doc, fields: doc ? save.fields(doc) : undefined } as const
}

export function useSave<Doc extends { version: string }, V extends Values>(save: Change<Doc, V>): Form<Doc, V>
export function useSave<Doc extends { version: string }, V extends Values>(save: Create<Doc, V>): Form<null, V> & { created: Doc | null }
export function useSave<Doc extends { version: string }, V extends Values>(
  save: Change<Doc, V> | Create<Doc, V>,
): Form<Doc | null, V> & { created: Doc | null } {
  const client = useQueryClient()
  const name = `${save.document}/${save.action}`
  const mutationKey = ['save', name]
  const [openedAt] = useState(() => Date.now())
  const [discarded, setDiscarded] = useState('')
  const { queryKey, query, problem, doc, fields } = useDocument(save)
  const version = doc?.version ?? null
  const latest = fields ?? nothing
  const draft = useDraft(name)
  const isSavingAnywhere = useIsMutating({ mutationKey }) > 0
  const isWaiting = (id: string) => readDraft(name)?.sent?.id === id

  const mutation = useMutation({
    mutationKey,
    mutationFn: ({ version: seen, id, values }: Attempt<V>) => {
      const header = { 'Idempotency-Key': id }
      return answer(save.creates ? save.send(values, header) : save.send(values, { ...header, 'If-Match': `"${seen}"` }))
    },
    onSuccess: async (saved, { id }) => {
      await client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, saved)
      if (isWaiting(id)) writeDraft(name, null)
      client.invalidateQueries().catch(reportError)
    },
    onError: async (error, { id, mine, repeated }) => {
      if (!refusalOf(error, repeated)) return
      const stored = readDraft(name)
      if (stored && isWaiting(id)) writeDraft(name, Object.keys(mine).length > 0 ? { ...stored, sent: null } : null)
      await client.invalidateQueries({ queryKey })
    },
  })
  const { variables: attempt, error, isSuccess: isSaved, submittedAt: savedAt } = mutation
  const isSaving = mutation.isPending || isSavingAnywhere
  const isRepeated = attempt?.repeated === true
  const refusal = refusalOf(error, isRepeated)
  const { own, clashes, others } = compare(draft ?? { base: latest, mine: nothing }, latest)

  const reload = () => {
    client.invalidateQueries({ queryKey }).catch(reportError)
  }
  const discard = () => {
    writeDraft(name, null)
    mutation.reset()
    setDiscarded(name)
    reload()
  }
  const send = (mine: Values) => {
    if (!fields || client.isMutating({ mutationKey }) > 0) return
    const waiting = readDraft(name)
    const sent = waiting?.sent ?? { id: crypto.randomUUID(), values: merge(fields, mine) }
    const kept = waiting?.sent ? waiting : { version, base: fields, mine, at: Date.now() }
    writeDraft(name, { ...kept, sent })
    setDiscarded('')
    mutation.mutate({ version: kept.version, id: sent.id, values: merge(fields, sent.values), mine: kept.mine, repeated: kept === waiting })
  }

  return {
    doc: save.creates && doc ? null : doc,
    created: save.creates && doc && !draft?.sent && !isSaving ? doc : null,
    values: fields && merge(fields, draft?.sent?.values ?? draft?.mine ?? nothing),
    problem,
    reload,
    status: statusOf({ isSaving, draft, version, fields: latest, attempt, refusal, isSaved, isDiscarded: discarded === name, openedAt }),
    refusal,
    isLoggedOut: error instanceof ApiError && error.status === 401,
    isRepeated,
    sendsUnchanged: save.creates === true || Object.keys(latest).length === 0,
    openedAt,
    savedAt,
    draft,
    latest,
    own,
    clashes,
    others,
    change: (field, value) => {
      const now = readDraft(name)
      if (fields && !isSaving && !now?.sent) writeDraft(name, edit(now, version, fields, field, value, Date.now()))
    },
    submit: () => send(pick(draft?.mine ?? nothing, own)),
    choose: (theirs) => {
      const mine = pick(draft?.mine ?? nothing, own.filter((field) => !theirs.includes(field)))
      if (Object.keys(mine).length > 0) send(mine)
      else discard()
    },
    discard,
  }
}
