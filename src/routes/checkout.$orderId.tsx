import { createFileRoute, Navigate } from '@tanstack/react-router'
import { Checkout } from '@/features/Checkout'
import { prepareOrder } from '@/queries/orders'

const isId = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i

export const Route = createFileRoute('/checkout/$orderId')({
  loader: ({ context, params, preload }) => {
    if (!preload && isId.test(params.orderId)) prepareOrder(context.client, params.orderId)
  },
  component: CheckoutPage,
})

function CheckoutPage() {
  const { orderId } = Route.useParams()
  return isId.test(orderId) ? <Checkout key={orderId} orderId={orderId} /> : <Navigate to="/" replace />
}
