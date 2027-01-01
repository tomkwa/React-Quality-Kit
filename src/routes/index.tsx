import { createFileRoute, redirect } from '@tanstack/react-router'
import { inLanguages } from '@/domain/language'

export const Route = createFileRoute('/')({
  staticData: { menu: { place: 2, name: inLanguages({ pl: 'Nowe zamówienie', en: 'New order' }) } },
  beforeLoad: () => redirect({ to: '/checkout/$orderId', params: { orderId: crypto.randomUUID() }, replace: true, throw: true }),
})
