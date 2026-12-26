import { createRootRoute, Outlet } from '@tanstack/react-router'
import { Unfinished } from '@/components/Unfinished'

export const Route = createRootRoute({ component: Root })

const places = {
  'orders/new': (id: string) => `/checkout/${id}`,
  'orders/note': (id: string) => `/orders/${id}`,
}

function Root() {
  return (
    <>
      <Outlet />
      <Unfinished places={places} />
    </>
  )
}
