import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link } from '@tanstack/react-router'
import { Shell } from '@/components/Shell'

export const Route = createRootRouteWithContext<{ client: QueryClient }>()({ component: Shell, notFoundComponent: NotFound })

function NotFound() {
  return (
    <main className="mx-auto grid max-w-3xl justify-items-start gap-4 p-6">
      <h1 className="text-xl font-semibold">Nie ma takiej strony</h1>
      <Link to="/" className="flex min-h-11 items-center underline underline-offset-4">
        Przejdź na początek
      </Link>
    </main>
  )
}
