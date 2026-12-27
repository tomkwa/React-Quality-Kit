import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  beforeLoad: () => redirect({ to: '/checkout/$orderId', params: { orderId: crypto.randomUUID() }, replace: true, throw: true }),
})
