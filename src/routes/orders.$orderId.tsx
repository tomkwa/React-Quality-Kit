import { createFileRoute } from '@tanstack/react-router'
import { OrderNote } from '@/features/OrderNote'
import { prepareOrder } from '@/queries/orders'

export const Route = createFileRoute('/orders/$orderId')({
  loader: ({ context, params }) => prepareOrder(context.client, params.orderId),
  component: OrderPage,
})

function OrderPage() {
  const { orderId } = Route.useParams()
  return <OrderNote key={orderId} orderId={orderId} />
}
