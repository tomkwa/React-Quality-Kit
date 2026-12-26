import type { components, paths } from '../src/queries/api.gen.ts'
import type { Request } from './api.ts'

type Price = paths['/orders/quote']['post']['requestBody']['content']['application/json']
type Order = Omit<components['schemas']['Order'], 'version'>

export const createState = () => ({ orders: new Map<string, { price: Price; note: string }>() })
type State = ReturnType<typeof createState>

const due = ({ amountCents, discountPct = 0 }: Price) => Math.floor((amountCents * (100 - discountPct) + 50) / 100)

export function answer(route: string, { params: { orderId = '' }, body, state: { orders } }: Request<State>): object | string | undefined {
  const order = orders.get(orderId)
  switch (route) {
    case 'POST /orders/quote':
      return { amountCents: due(body) }
    case 'POST /orders': {
      const { orderId: id, amountCents, discountPct = 0 } = body
      const taken = orders.get(id)
      if (taken && (taken.price.amountCents !== amountCents || taken.price.discountPct !== discountPct)) return 'ORDER_CONFLICT'
      orders.set(id, taken ?? { price: { amountCents, discountPct }, note: '' })
      return undefined
    }
    case 'GET /orders/{orderId}':
      return order && ({ orderId, amountCents: due(order.price), note: order.note, invoice: 'issued' } satisfies Order)
    case 'PUT /orders/{orderId}/note':
      if (order) order.note = body.note
      return undefined
    default:
      throw new Error(`No handler for ${route}`)
  }
}
