import { useSyncExternalStore } from 'react'
import { dayAt } from '@/domain/day'

const oneMinute = 60_000

function subscribe(listener: () => void) {
  const timer = setInterval(listener, oneMinute)
  document.addEventListener('visibilitychange', listener)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', listener)
  }
}

export const useToday = () => useSyncExternalStore(subscribe, () => dayAt(new Date()))
