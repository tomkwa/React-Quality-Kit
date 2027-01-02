import { createFileRoute } from '@tanstack/react-router'
import { cardOf } from '@/domain/orderCard'
import { OrderCard } from '@/features/OrderCard'
import { prepareOrder, prepareOrderHistory } from '@/queries/orders'

export const Route = createFileRoute('/orders/$orderId')({
  validateSearch: cardOf,
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) => {
    prepareOrder(context.client, params.orderId)
    if (deps.tab === 'history') prepareOrderHistory(context.client, params.orderId)
  },
  component: OrderPage,
})

function OrderPage() {
  const { orderId } = Route.useParams()
  const { tab } = Route.useSearch()
  return <OrderCard key={orderId} orderId={orderId} tab={tab} />
}
