import { useState } from 'react'
import { useMutation, useMutationState, useQuery, useQueryClient, type MutationState } from '@tanstack/react-query'
import { compare, edit, isEmpty, isNotSaved, isSame, merge, pick, shownValues, statusOf, trim, type Draft, type Refusal, type Status, type Values } from '@/domain/draft'
import { isOnlyHere, readDraft, useDraft, useHiddenDrafts, writeDraft } from '@/integrations/drafts'
import { answer, ApiError } from './api'

type Answer<Doc> = Promise<{ data?: Doc }>
type SaveId = { 'Idempotency-Key': string }
type Common<Doc> = { document: string; action: string; load: (signal: AbortSignal) => Answer<Doc> }

type Change<Doc, V> = Common<Doc> & {
  creates?: false
  isAction?: boolean
  loaded?: Doc | undefined
  fields: (doc: Doc) => V
  send: (values: V, header: SaveId & { 'If-Match': string }) => Answer<Doc>
}
type Create<Doc, V> = Common<Doc> & {
  creates: true
  isAction?: undefined
  loaded?: undefined
  fields: () => V
  send: (values: V, header: SaveId) => Answer<Doc>
}

type Submit = { chosen?: Values; isPart?: boolean; ask?: () => void }
type Attempt<V> = Submit & { action: string; version: string | null; id: string; at: number; base: Values; values: V; mine: Values; repeated: boolean; resent: number }
type Save<Doc, V> = MutationState<Doc, Error, Attempt<V>>

export type Form<Doc, V extends Values> = {
  name: string
  doc: Doc | undefined
  values: V | undefined
  problem: 'loading' | 'missing' | 'failed' | 'gone'
  reload: () => void
  status: Status
  statusAsPart: Status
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
  submit: (how?: Submit) => void
  choose: (theirs: string[], how?: Submit) => void
  discard: () => void
}

const isApiError = (error: unknown, ...statuses: number[]) => error instanceof ApiError && statuses.includes(error.status)
const missingAsNull = (error: unknown) => {
  if (isApiError(error, 404)) return null
  throw error
}
const refusalOf = (error: Error | null, attempt: { mine: Values; repeated: boolean } | undefined) =>
  error instanceof ApiError && attempt && isNotSaved(error, attempt.repeated) ? { status: error.status, code: error.code, mine: attempt.mine } : null
const isWhole = <V extends Values>(values: Values, base: Values): values is V => Object.keys(base).every((field) => Object.hasOwn(values, field))
const nothing: Values = {}
const mostResends = 5

const isBehind = (version: string, { variables, data, error }: Save<{ version: string }, unknown>) =>
  variables?.version === version && (data ? data.version !== version : isApiError(error, 404, 410, 412))
const newest = <Doc extends { version: string }>(loaded: Doc | undefined, read: Doc | null | undefined, saves: Save<Doc, unknown>[]) =>
  loaded && (read === undefined || !saves.some((save) => isBehind(loaded.version, save))) ? loaded : read

function useDocument<Doc extends { version: string }, V>(save: Change<Doc, V> | Create<Doc, V>, queryKey: string[], saves: Save<Doc, V>[]) {
  const client = useQueryClient()
  const { load, loaded } = save
  const query = {
    queryKey,
    queryFn: ({ signal }: { signal: AbortSignal }) => answer(load(signal)).catch(missingAsNull),
    retry: (count: number, error: Error) => count < 3 && !(error instanceof ApiError && error.status < 500),
  }
  const { data, isPending } = useQuery({ ...query, enabled: !loaded })
  const refresh = async () => {
    if (loaded) client.invalidateQueries().catch(reportError)
    await client.cancelQueries({ queryKey })
    return client.fetchQuery(query).catch(() => undefined)
  }
  const doc = newest(loaded, data, saves)
  const problem = isPending ? 'loading' : doc === null ? 'missing' : 'failed'
  const read = { version: doc ? doc.version : null, problem, refresh } as const
  if (save.creates) return { ...read, doc: doc && null, existing: doc ?? null, fields: doc === undefined ? undefined : save.fields() }
  return { ...read, doc, existing: null, fields: doc ? save.fields(doc) : undefined }
}
type Read<Doc extends { version: string }, V> = Pick<ReturnType<typeof useDocument<Doc, V>>, 'refresh' | 'version' | 'fields'>

function useAttempt<Doc extends { version: string }, V extends Values>(save: Change<Doc, V> | Create<Doc, V>, name: string, queryKey: string[], saves: Save<Doc, V>[], { refresh, version, fields }: Read<Doc, V>) {
  const client = useQueryClient()
  const mutationKey = ['save', save.document, save.action]
  const last = saves.filter(({ variables }) => variables?.action === save.action).at(-1)
  const fieldsOf: (doc: Doc) => V = save.fields

  const release = (id: string, isKept: boolean) => {
    const stored = readDraft(name)
    if (stored?.sent?.id === id) writeDraft(name, isKept ? { ...stored, sent: null } : null)
  }
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ version, id, values }: Attempt<V>) => {
      const header = { 'Idempotency-Key': id }
      return answer(save.creates ? save.send(values, header) : save.send(values, { ...header, 'If-Match': `"${version}"` }))
    },
    onSuccess: (saved, { id, version, at }) => {
      const { data: now, dataUpdatedAt = 0 } = client.getQueryState<Doc | null>(queryKey) ?? {}
      const isNewer = now && now.version !== version && dataUpdatedAt > at
      if (!isNewer) client.setQueryData(queryKey, saved)
      release(id, false)
      client.invalidateQueries().catch(reportError)
    },
    onError: async (error, sent) => {
      if (isApiError(error, 410)) {
        client.setQueryData(queryKey, null)
        release(sent.id, false)
      } else if (refusalOf(error, sent)) {
        const now = await refresh()
        if (!(now && isApiError(error, 412) && isSentAgain(now, sent))) release(sent.id, !save.isAction && !isEmpty(sent.mine))
      }
    },
  })
  function start(version: string | null, base: V, mine: Values, resent: number, how: Submit) {
    const next = { id: crypto.randomUUID(), values: merge(base, mine), at: Date.now() }
    writeDraft(name, { version, base, mine, sent: next, at: next.at })
    mutate({ ...how, ...next, action: save.action, version, base, mine, repeated: false, resent })
  }
  function isSentAgain(now: Doc, sent: Attempt<V>) {
    if (readDraft(name)?.sent?.id !== sent.id) return false
    const seen = fieldsOf(now)
    if (sent.isPart && sent.resent < mostResends && isSame(seen, sent.base)) {
      start(now.version, seen, sent.mine, sent.resent + 1, sent)
      return true
    }
    if (compare(sent, seen).clashes.length > 0) sent.ask?.()
    return false
  }
  const isBusy = () => client.isMutating({ mutationKey }) > 0
  const send = (chosen: Values, how: Submit) => {
    if (isBusy()) return
    const waiting = readDraft(name)
    if (waiting?.sent) {
      const values = fields ? merge(fields, waiting.sent.values) : waiting.sent.values
      const { version, base, mine, sent } = waiting
      if (isWhole<V>(values, base)) mutate({ ...how, action: save.action, version, id: sent.id, at: Date.now(), base, values, mine, repeated: true, resent: 0 })
    } else if (fields) start(version, fields, chosen, 0, how)
  }

  const { status, variables: attempt, error = null, data: saved, submittedAt = 0 } = last ?? {}
  return {
    isRepeated: attempt?.repeated === true,
    isSaving: status === 'pending',
    isSaved: status === 'success' && saved?.version === version,
    isStillSaved: Boolean(saved && fields && isSame(fieldsOf(saved), fields)),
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
  const name = `${save.document}/${save.action}`
  const queryKey = ['document', save.document]
  const [openedAt] = useState(() => Date.now())
  const [discarded, setDiscarded] = useState('')
  const saves = useMutationState<Save<Doc, V>>({ filters: { mutationKey: ['save', save.document] } })
  const { doc, existing, problem, ...read } = useDocument(save, queryKey, saves)
  const { version, fields } = read
  const { isBusy, send, forget, isStillSaved, ...outcome } = useAttempt(save, name, queryKey, saves, read)
  const draft = useDraft(name, (stored) => (fields ? trim(stored, existing ? nothing : fields) : stored))
  const latest = fields ?? nothing
  const changes = compare(draft, latest)
  const isLocked = outcome.isSaving || Boolean(draft?.sent)
  const isGone = outcome.failure === 410
  const situation = { ...outcome, draft, version, fields: latest, isDiscarded: discarded === name, openedAt, isAction: save.isAction === true }

  const reload = () => {
    forget()
    read.refresh().catch(reportError)
  }
  const discard = () => {
    writeDraft(name, null)
    setDiscarded(name)
    reload()
  }
  const sendOwn = (names: string[], how: Submit) => send(pick(draft?.mine ?? nothing, names), how)
  return {
    name,
    doc,
    ...outcome,
    isLocked,
    created: isLocked ? null : existing,
    problem: isGone ? 'gone' : problem,
    values: fields && !isGone ? shownValues(fields, draft) : undefined,
    reload,
    status: statusOf(situation),
    statusAsPart: statusOf({ ...situation, isSaved: isStillSaved, isPart: true }),
    sendsUnchanged: save.creates ? !outcome.isSaved : situation.isAction,
    openedAt,
    draft,
    isOnlyHere: isOnlyHere(name),
    latest,
    ...changes,
    change: (field, value) => {
      const now = readDraft(name)
      setDiscarded('')
      if (fields && !isBusy() && !now?.sent) writeDraft(name, edit(now, version, fields, field, value, Date.now()))
    },
    submit: (how = {}) => (how.chosen ? send(how.chosen, how) : sendOwn(changes.own, how)),
    choose: (theirs, how = {}) => {
      const chosen = changes.own.filter((field) => !theirs.includes(field))
      if (chosen.length > 0) sendOwn(chosen, how)
      else discard()
    },
    discard,
  }
}

export function useUnfinished() {
  const saving = useMutationState({ filters: { mutationKey: ['save'], status: 'pending' }, select: ({ options }) => options.mutationKey?.slice(1).join('/') })
  return useHiddenDrafts().filter(({ name }) => !saving.includes(name))
}
