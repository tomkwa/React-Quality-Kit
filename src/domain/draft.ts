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

export const shownValues = <V extends Values>(fields: V, draft: Draft | null) => merge(fields, draft?.sent?.values ?? draft?.mine ?? {})

const differing = (values: Values, others: Values) => Object.keys(values).filter((name) => values[name] !== others[name])

export function edit(draft: Draft | null, version: string | null, fields: Values, name: string, value: string, at: number): Draft | null {
  const { base, mine, version: seen } = draft ?? { base: fields, mine: {}, version }
  const next = Object.fromEntries(Object.entries({ ...mine, [name]: value }).filter(([key, text]) => key !== name || text !== fields[name]))
  if (Object.keys(next).length === 0) return null
  const start = Object.hasOwn(mine, name) ? base : merge(base, { [name]: fields[name] ?? '' })
  return { version: seen, base: start, mine: next, sent: null, at }
}

export function compare(draft: Pick<Draft, 'base' | 'mine'> | null, fields: Values) {
  const { base, mine } = draft ?? { base: fields, mine: {} }
  const theirs = differing(fields, merge(fields, base))
  const own = differing(merge(fields, mine), fields)
  return { own, clashes: own.filter((name) => theirs.includes(name)), others: theirs.filter((name) => !own.includes(name)) }
}

export const pick = (values: Values, names: string[]): Values => Object.fromEntries(Object.entries(values).filter(([name]) => names.includes(name)))

export function trim(draft: Draft, fields: Values): Draft | null {
  const { own } = compare(draft, fields)
  if (draft.sent || own.length === Object.keys(draft.mine).length) return draft
  return own.length > 0 ? { ...draft, mine: pick(draft.mine, own) } : null
}

const neverSaved = new Set([400, 404, 409, 412])
const neverRead = new Set([413, 415])
const neverSavedAtFirst = new Set([401, 403, 429])

export const isNotSaved = ({ status, code }: { status: number; code: string }, repeated: boolean) =>
  (neverSaved.has(status) && code !== 'UNKNOWN') || neverRead.has(status) || (neverSavedAtFirst.has(status) && !repeated)

export type Refusal = { status: number; code: string; mine: Values }

type Situation = {
  isSaving: boolean
  draft: Draft | null
  version: string | null
  fields: Values
  isRepeated: boolean
  refusal: Refusal | null
  isSaved: boolean
  isDiscarded: boolean
  openedAt: number
  isPart?: boolean
  isAction?: boolean
}

const needsOtherData = new Set([400, 409, 413])
export const isSame = (values: Values, others: Values) => differing(values, others).length + differing(others, values).length === 0
export const isEmpty = (values: Values) => Object.keys(values).length === 0

export const hasReason = (refusal: Refusal | null): refusal is Refusal => refusal !== null && refusal.status !== 412

function statusOfOthers(draft: Draft, { version, fields, refusal, isPart }: Situation) {
  if (draft.version === version) return null
  const { clashes, others } = compare(draft, fields)
  if (clashes.length > 0) return 'clash'
  return others.length > 0 || !(isPart || hasReason(refusal)) ? 'other' : null
}

function statusOfDraft(draft: Draft, situation: Situation) {
  const { fields, refusal, openedAt } = situation
  if (compare(draft, fields).own.length === 0) return null
  const others = statusOfOthers(draft, situation)
  if (others) return others
  if (!refusal) return draft.at < openedAt ? 'restored' : 'edited'
  return needsOtherData.has(refusal.status) && !isSame(draft.mine, refusal.mine) ? 'corrected' : 'refused'
}

const isTaken = ({ status, mine }: Refusal, fields: Values) => status === 412 && !isEmpty(mine) && isSame(merge(fields, mine), fields)

function statusWithoutDraft({ refusal, isSaved, isDiscarded, isAction, fields }: Situation) {
  if (refusal && (isAction || isEmpty(refusal.mine))) return isTaken(refusal, fields) ? 'taken' : 'refused'
  if (isDiscarded) return 'discarded'
  return isSaved ? 'saved' : 'clean'
}

export function statusOf(situation: Situation) {
  const { isSaving, isRepeated, draft } = situation
  if (isSaving) return isRepeated ? 'checking' : 'saving'
  if (draft?.sent) return 'unknown'
  return (draft && statusOfDraft(draft, situation)) ?? statusWithoutDraft(situation)
}

export type Status = ReturnType<typeof statusOf>
