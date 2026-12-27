import { createFileRoute, Navigate } from '@tanstack/react-router'
import { Checkout } from '@/features/Checkout'

const isId = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i

export const Route = createFileRoute('/checkout/$orderId')({ component: CheckoutPage })

function CheckoutPage() {
  const { orderId } = Route.useParams()
  return isId.test(orderId) ? <Checkout key={orderId} orderId={orderId} /> : <Navigate to="/" replace />
}
