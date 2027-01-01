import type { components, paths } from '../../src/queries/api.gen.ts'
import type { Request } from '../api.ts'

type Price = paths['/orders/quote']['post']['requestBody']['content']['application/json']
type Order = Omit<components['schemas']['Order'], 'version'>
type Page = paths['/orders']['get']['responses'][200]['content']['application/json']
type Stored = { price: Price; note: string; invoice: Order['invoice'] }

const pageSize = 50
const notes = ['', 'Zadzwonić przed dostawą', '', 'Odbiór osobisty', 'Klient prosi o fakturę pocztą', '']
const invoices = ['issued', 'issued', 'waiting', 'issued', 'stuck'] as const

// Enough orders for a list that nobody can draw or load all at once.
const oldOrders = () =>
  Array.from({ length: 1000 }, (_, index): [string, Stored] => [
    `ZAM-${String(index + 1).padStart(4, '0')}`,
    { price: { amountCents: 5_000 + ((index * 7_919) % 90_000), discountPct: 0 }, note: notes[index % notes.length]!, invoice: invoices[index % invoices.length]! },
  ])

export const createState = () => ({ orders: new Map(oldOrders()) })
type State = ReturnType<typeof createState>

const due = ({ amountCents, discountPct = 0 }: Price) => Math.floor((amountCents * (100 - discountPct) + 50) / 100)
const show = (orderId: string, { price, note, invoice }: Stored): Order => ({ orderId, amountCents: due(price), note, invoice })

function pageOf(orders: State['orders'], query: URLSearchParams): Page {
  const [text, invoice, after] = [(query.get('q') ?? '').toLowerCase(), query.get('invoice'), query.get('after')]
  const newest = [...orders].reverse()
  const rest = after === null ? newest : newest.slice(newest.findIndex(([orderId]) => orderId === after) + 1)
  const found = rest.filter(([orderId, order]) => (!invoice || order.invoice === invoice) && `${orderId}\n${order.note}`.toLowerCase().includes(text))
  const page = found.slice(0, pageSize).map(([orderId, order]) => show(orderId, order))
  return { orders: page, next: found.length > pageSize ? page.at(-1)!.orderId : null }
}

export const answers = {
  'POST /orders/quote': ({ body }: Request<State>) => ({ amountCents: due(body) }),
  'GET /orders': ({ query, state: { orders } }: Request<State>) => pageOf(orders, query),
  'POST /orders': ({ body, state: { orders } }: Request<State>) => {
    const { orderId, amountCents, discountPct = 0 } = body
    const taken = orders.get(orderId)
    if (taken && (taken.price.amountCents !== amountCents || taken.price.discountPct !== discountPct)) return 'ORDER_CONFLICT'
    orders.set(orderId, taken ?? { price: { amountCents, discountPct }, note: '', invoice: 'issued' })
    return undefined
  },
  'GET /orders/{orderId}': ({ params: { orderId = '' }, state: { orders } }: Request<State>) => {
    const order = orders.get(orderId)
    return order && show(orderId, order)
  },
  'PUT /orders/{orderId}/note': ({ params: { orderId = '' }, body, state: { orders } }: Request<State>) => {
    const order = orders.get(orderId)
    if (order) order.note = body.note
    return undefined
  },
}
