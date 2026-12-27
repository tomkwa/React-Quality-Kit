import { createFileRoute } from '@tanstack/react-router'
import { OrderNote } from '@/features/OrderNote'

export const Route = createFileRoute('/orders/$orderId')({ component: OrderPage })

function OrderPage() {
  const { orderId } = Route.useParams()
  return <OrderNote key={orderId} orderId={orderId} />
}
