import { createFileRoute } from '@tanstack/react-router'
import { inLanguages } from '@/domain/language'
import { filterOf } from '@/domain/orders/orderFilter'
import { Orders } from '@/features/Orders'
import { prepareOrders } from '@/queries/orders'

export const Route = createFileRoute('/orders/')({
  staticData: { menu: { place: 1, name: inLanguages({ pl: 'Zamówienia', en: 'Orders' }), isLoadedEarly: true } },
  validateSearch: filterOf,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => prepareOrders(context.client, deps),
  component: OrdersPage,
})

function OrdersPage() {
  return <Orders filter={Route.useSearch()} />
}
