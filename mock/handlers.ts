import type { paths } from '../src/queries/api.gen.ts'

type Body<Path extends keyof paths> = paths[Path]['post']['requestBody']['content']['application/json']
type Answer<Path extends keyof paths> = paths[Path]['post']['responses'][200]['content']['application/json']

export const createState = () => ({ orders: new Map<string, Body<'/orders'>>() })
export type State = ReturnType<typeof createState>

const due = ({ amountCents, discountPct = 0 }: Body<'/orders/quote'>) => Math.floor((amountCents * (100 - discountPct) + 50) / 100)

function quote(body: Body<'/orders/quote'>): [number, Answer<'/orders/quote'>] {
  return [200, { amountCents: due(body) }]
}

function place({ orders }: State, body: Body<'/orders'>): [number, Answer<'/orders'> | { error: string }] {
  const saved = orders.get(body.orderId) ?? body
  if (saved.amountCents !== body.amountCents || (saved.discountPct ?? 0) !== (body.discountPct ?? 0)) {
    return [409, { error: 'ORDER_CONFLICT' }]
  }
  orders.set(body.orderId, body)
  return [200, { orderId: body.orderId, amountCents: due(body), status: 'invoiced' }]
}

type Request = { params: Record<string, string>; query: URLSearchParams; body: any; state: State }

export function answer(route: string, { body, state }: Request): [number, object] {
  switch (route) {
    case 'POST /orders/quote':
      return quote(body)
    case 'POST /orders':
      return place(state, body)
    default:
      return [404, { error: 'NOT_FOUND' }]
  }
}
