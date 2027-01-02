import type { components, paths } from '../../src/queries/api.gen.ts'
import type { Request } from '../api.ts'

type Price = paths['/orders/quote']['post']['requestBody']['content']['application/json']
type Order = Omit<components['schemas']['Order'], 'version'>
type Page = paths['/orders']['get']['responses'][200]['content']['application/json']
type Change = components['schemas']['Change']
type Stored = { price: Price; note: string; invoice: Order['invoice']; cancelled: string | null; changes: Change[] }

const pageSize = 50
const notes = ['', 'Zadzwonić przed dostawą', '', 'Odbiór osobisty', 'Klient prosi o fakturę pocztą', '']
const invoices = ['issued', 'issued', 'waiting', 'issued', 'stuck'] as const

// Enough orders for a list that nobody can draw or load all at once.
const oldOrders = () =>
  Array.from({ length: 1000 }, (_, index): [string, Stored] => {
    const note = notes[index % notes.length]!
    const changes: Change[] = note ? [{ changeId: '1', at: new Date(Date.UTC(2026, 0, 1, index)).toISOString(), kind: 'noted', text: note }] : []
    const price = { amountCents: 5_000 + ((index * 7_919) % 90_000), discountPct: 0 }
    return [`ZAM-${String(index + 1).padStart(4, '0')}`, { price, note, invoice: invoices[index % invoices.length]!, cancelled: null, changes }]
  })

export const createState = () => ({ orders: new Map(oldOrders()) })
type State = ReturnType<typeof createState>

const due = ({ amountCents, discountPct = 0 }: Price) => Math.floor((amountCents * (100 - discountPct) + 50) / 100)
const show = (orderId: string, { price, note, invoice, cancelled }: Stored): Order => ({ orderId, amountCents: due(price), note, invoice, cancelled })

function record({ changes }: Stored, kind: Change['kind'], text: string) {
  changes.unshift({ changeId: String(changes.length + 1), at: new Date().toISOString(), kind, text })
}

function pageOf(orders: State['orders'], query: URLSearchParams): Page {
  const [text, invoice, after] = [(query.get('q') ?? '').toLowerCase(), query.get('invoice'), query.get('after')]
  const newest = [...orders].reverse()
  const isFound = ([orderId, order]: [string, Stored]) => (!invoice || order.invoice === invoice) && `${orderId}\n${order.note}`.toLowerCase().includes(text)
  const rest = after === null ? newest : newest.slice(newest.findIndex(([orderId]) => orderId === after) + 1)
  const found = rest.filter(isFound)
  const page = found.slice(0, pageSize).map(([orderId, order]) => show(orderId, order))
  const sumCents = newest.filter(isFound).reduce((sum, [, { price, cancelled }]) => (cancelled === null ? sum + due(price) : sum), 0)
  return { orders: page, next: found.length > pageSize ? page.at(-1)!.orderId : null, sumCents }
}

export const answers = {
  'POST /orders/quote': ({ body }: Request<State>) => ({ amountCents: due(body) }),
  'GET /orders': ({ query, state: { orders } }: Request<State>) => pageOf(orders, query),
  'POST /orders': ({ body, state: { orders } }: Request<State>) => {
    const { orderId, amountCents, discountPct = 0 } = body
    const taken = orders.get(orderId)
    if (taken && (taken.price.amountCents !== amountCents || taken.price.discountPct !== discountPct)) return 'ORDER_CONFLICT'
    orders.set(orderId, taken ?? { price: { amountCents, discountPct }, note: '', invoice: 'issued', cancelled: null, changes: [] })
    return undefined
  },
  'GET /orders/{orderId}': ({ params: { orderId = '' }, state: { orders } }: Request<State>) => {
    const order = orders.get(orderId)
    return order && show(orderId, order)
  },
  'PUT /orders/{orderId}/note': ({ params: { orderId = '' }, body, state: { orders } }: Request<State>) => {
    const order = orders.get(orderId)
    if (!order || order.note === body.note) return undefined
    order.note = body.note
    record(order, 'noted', body.note)
    return undefined
  },
  'PUT /orders/{orderId}/cancellation': ({ params: { orderId = '' }, body, state: { orders } }: Request<State>) => {
    const order = orders.get(orderId)
    if (order?.invoice === 'stuck') return 'INVOICE_STUCK'
    if (!order) return undefined
    order.cancelled = body.reason
    record(order, 'cancelled', body.reason)
    return undefined
  },
  'GET /orders/{orderId}/history': ({ params: { orderId = '' }, state: { orders } }: Request<State>) => {
    const order = orders.get(orderId)
    return order && { changes: order.changes }
  },
}
