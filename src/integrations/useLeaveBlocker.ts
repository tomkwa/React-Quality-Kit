import { useEffect } from 'react'
import { useBlocker } from '@tanstack/react-router'

export function useLeaveBlocker(isUnsafe: boolean) {
  const leaving = useBlocker({ shouldBlockFn: () => isUnsafe, enableBeforeUnload: isUnsafe, withResolver: true })
  useEffect(() => leaving.reset, [leaving.reset])
  return leaving
}
