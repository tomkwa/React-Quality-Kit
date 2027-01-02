import { createFileRoute, Navigate } from '@tanstack/react-router'
import { isId } from '@/domain/id'
import { Checkout } from '@/features/Checkout'
import { prepareOrder } from '@/queries/orders'

export const Route = createFileRoute('/checkout/$orderId')({
  loader: ({ context, params, preload }) => {
    if (!preload && isId(params.orderId)) prepareOrder(context.client, params.orderId)
  },
  component: CheckoutPage,
})

function CheckoutPage() {
  const { orderId } = Route.useParams()
  return isId(orderId) ? <Checkout key={orderId} orderId={orderId} /> : <Navigate to="/" replace />
}
