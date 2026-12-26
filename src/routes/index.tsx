import { createFileRoute, redirect } from '@tanstack/react-router'
import { unfinishedOrder } from '@/queries/orders'

export const Route = createFileRoute('/')({
  beforeLoad: () => redirect({ to: '/checkout/$orderId', params: { orderId: unfinishedOrder() ?? crypto.randomUUID() }, replace: true, throw: true }),
})
