import { createFileRoute } from '@tanstack/react-router'
import { Checkout } from '@/features/Checkout'

export const Route = createFileRoute('/checkout/$orderId')({ component: CheckoutPage })

function CheckoutPage() {
  const { orderId } = Route.useParams()
  return <Checkout orderId={orderId} />
}
