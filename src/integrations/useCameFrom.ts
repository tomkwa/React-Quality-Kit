import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'

export function useCameFrom() {
  const router = useRouter()
  const [pathname] = useState(() => router.state.resolvedLocation?.pathname)
  return pathname
}
