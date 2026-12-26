export type Values = Record<string, string>

export type Draft = {
  version: string | null
  base: Values
  mine: Values
  sent: { id: string; values: Values } | null
  at: number
}

export function merge<V extends Values>(fields: V, stored: Values): V {
  const known = Object.entries(stored).filter(([name]) => Object.hasOwn(fields, name))
  return { ...fields, ...Object.fromEntries(known) }
}

export const differing = (values: Values, others: Values) => Object.keys(values).filter((name) => values[name] !== others[name])

export function edit(draft: Draft | null, version: string | null, fields: Values, name: string, value: string, at: number): Draft | null {
  const { base, mine, version: seen } = draft ?? { base: fields, mine: {}, version }
  const next = Object.fromEntries(Object.entries({ ...mine, [name]: value }).filter(([key, text]) => key !== name || text !== fields[name]))
  if (Object.keys(next).length === 0) return null
  const start = Object.hasOwn(mine, name) ? base : merge(base, { [name]: fields[name] ?? '' })
  return { version: seen, base: start, mine: next, sent: null, at }
}

export function compare({ base, mine }: Pick<Draft, 'base' | 'mine'>, fields: Values) {
  const theirs = differing(fields, merge(fields, base))
  const own = differing(merge(fields, mine), fields)
  return { own, clashes: own.filter((name) => theirs.includes(name)), others: theirs.filter((name) => !own.includes(name)) }
}

const neverSaved = new Set([400, 404, 409, 412])
const neverSavedAtFirst = new Set([401, 429])

export const isNotSaved = ({ status, code }: { status: number; code: string }, repeated: boolean) =>
  (neverSaved.has(status) && code !== 'UNKNOWN') || (neverSavedAtFirst.has(status) && !repeated)

export type Refusal = { status: number; code: string }

type Situation = {
  isSaving: boolean
  draft: Draft | null
  version: string | null
  fields: Values
  attempt: { repeated: boolean; mine: Values } | undefined
  refusal: Refusal | null
  isSaved: boolean
  isDiscarded: boolean
  openedAt: number
}

const isCorrected = ({ status }: Refusal, mine: Values, refused: Values) =>
  (status === 400 || status === 409) && differing(mine, refused).length + differing(refused, mine).length > 0

function statusOfDraft(draft: Draft, { version, fields, attempt, refusal, openedAt }: Situation) {
  const { own, clashes } = compare(draft, fields)
  if (own.length === 0) return null
  if (draft.version !== version) return clashes.length > 0 ? 'clash' : 'other'
  if (refusal) return isCorrected(refusal, draft.mine, attempt?.mine ?? {}) ? 'corrected' : 'refused'
  return draft.at < openedAt ? 'restored' : 'edited'
}

export function statusOf(situation: Situation) {
  const { isSaving, draft, attempt, refusal, isSaved, isDiscarded } = situation
  if (isSaving) return attempt?.repeated ? 'checking' : 'saving'
  if (draft?.sent) return 'unknown'
  const status = draft && statusOfDraft(draft, situation)
  if (status) return status
  if (refusal && attempt && Object.keys(attempt.mine).length === 0) return 'refused'
  if (isDiscarded) return 'discarded'
  return isSaved ? 'saved' : 'clean'
}

export type Status = ReturnType<typeof statusOf>
