import { createFileRoute } from '@tanstack/react-router'
import { filterOf } from '@/domain/orderFilter'
import { Orders } from '@/features/Orders'
import { prepareOrders } from '@/queries/orders'

export const Route = createFileRoute('/orders/')({
  validateSearch: filterOf,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => prepareOrders(context.client, deps),
  component: OrdersPage,
})

function OrdersPage() {
  return <Orders filter={Route.useSearch()} />
}
