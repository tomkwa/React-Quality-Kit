import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext } from '@tanstack/react-router'
import { NoSuchPage } from '@/components/NoSuchPage'
import { Shell } from '@/components/Shell'

export const Route = createRootRouteWithContext<{ client: QueryClient }>()({ component: Shell, notFoundComponent: NoSuchPage })
