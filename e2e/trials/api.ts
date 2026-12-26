import type { Request } from '../../mock/api.ts'

// The fake API of the trial screens. The template has no refund, no shipping and no product, so the tests bring their own.
const text = { type: 'string' }
const integer = { type: 'integer' }
const flag = { type: 'boolean' }
const list = (items: object) => ({ type: 'array', items })
const object = (properties: object) => ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties })
const answers = (properties: object) => ({ responses: { 200: { content: { 'application/json': { schema: object({ ...properties, version: text }) } } } } })

const order = answers({ items: list(object({ id: text, name: text, priceCents: integer, left: integer })) })
const shipment = answers({ isShipped: flag, place: text })
const parcelFields = { id: text, isSent: flag, note: text, name: text, city: text }
const parcel = answers(parcelFields)
const product = answers({ category: text, isVisible: flag, sizes: list(text) })

export const contract = {
  paths: {
    '/orders/{id}': { get: order },
    '/orders/{id}/refunds': { post: order },
    '/shipments': { get: answers({ shipped: integer }) },
    '/shipments/{id}': { get: shipment },
    '/shipments/{id}/shipped': { put: shipment },
    '/shipments/{id}/place': { put: shipment },
    '/products/{id}': { get: product, put: product },
    '/parcels': { get: answers({ parcels: list(object({ ...parcelFields, version: text })) }) },
    '/parcels/{id}': { get: parcel },
    '/parcels/{id}/sent': { put: parcel },
    '/parcels/{id}/note': { put: parcel },
    '/parcels/{id}/address': { put: parcel },
  },
}

export const createState = () => ({
  order: {
    items: [
      { id: 'cup', name: 'Kubek', priceCents: 4500, left: 3 },
      { id: 'coffee', name: 'Kawa', priceCents: 5200, left: 2 },
    ],
  },
  shipment: { isShipped: false, place: 'Magazyn' },
  product: { category: 'mug', isVisible: true, sizes: ['S', 'M'] },
  // The last one has no city, so it cannot be sent.
  parcels: ['Ania', 'Bartek', 'Celina', 'Darek', 'Ewa', 'Filip'].map((name, index) => ({ id: String(index + 1), isSent: false, note: '', name, city: index === 5 ? '' : 'Gdynia' })),
})

export function answer(route: string, { body, state, params, versionOf }: Request<ReturnType<typeof createState>>): object | string | undefined {
  const parcel = state.parcels.find(({ id }) => id === params.id)
  switch (route) {
    case 'GET /orders/{id}':
      return state.order
    case 'POST /orders/{id}/refunds':
      for (const item of state.order.items) item.left -= body[item.id] ?? 0
      return state.order.items.some(({ left }) => left < 0) ? 'TOO_MANY' : undefined
    case 'GET /shipments':
      return { shipped: Number(state.shipment.isShipped) }
    case 'GET /shipments/{id}':
      return state.shipment
    case 'PUT /shipments/{id}/shipped':
    case 'PUT /shipments/{id}/place':
      Object.assign(state.shipment, body)
      return undefined
    case 'GET /products/{id}':
      return state.product
    case 'PUT /products/{id}':
      state.product = body
      return undefined
    case 'GET /parcels':
      return { parcels: state.parcels.map((one) => ({ ...one, version: versionOf(`/parcels/${one.id}`) })) }
    case 'GET /parcels/{id}':
      return parcel
    case 'PUT /parcels/{id}/sent':
      if (body.isSent && !parcel?.city) return 'NO_CITY'
      Object.assign(parcel ?? {}, body)
      return undefined
    case 'PUT /parcels/{id}/note':
    case 'PUT /parcels/{id}/address':
      Object.assign(parcel ?? {}, body)
      return undefined
    default:
      throw new Error(`No handler for ${route}`)
  }
}
