import type { Request } from './api.ts'
import * as orders from './handlers/orders.ts'

// One file for each subject. Adding or removing a subject is one line here and its file.
const subjects = { orders }

type Subjects = typeof subjects
type State = { [Name in keyof Subjects]: ReturnType<Subjects[Name]['createState']> }
type Handler = (request: Request<any>) => object | string | undefined

const entries = Object.entries(subjects)
const handlers = new Map<string, { subject: string; handle: Handler }>()
for (const [subject, { answers }] of entries)
  for (const [route, handle] of Object.entries<Handler>(answers)) {
    if (handlers.has(route)) throw new Error(`Two handlers for ${route}`)
    handlers.set(route, { subject, handle })
  }

export const createState = () => Object.fromEntries(entries.map(([subject, { createState }]) => [subject, createState()])) as State

export function answer(route: string, request: Request<State>) {
  const found = handlers.get(route)
  if (!found) throw new Error(`No handler for ${route}`)
  return found.handle({ ...request, state: request.state[found.subject as keyof Subjects], all: request.state })
}
