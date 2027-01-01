import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/icon'

const looks = {
  saved: { icon: 'check', role: 'status', className: 'text-good' },
  good: { icon: 'check', role: 'status', className: 'text-good' },
  wait: { icon: 'spinner', role: 'status', className: 'text-muted-foreground' },
  warn: { icon: 'warn', role: 'alert', className: 'text-warn' },
  error: { icon: 'error', role: 'alert', className: 'text-destructive' },
} as const

export type Tone = keyof typeof looks

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { icon, role, className } = looks[tone]
  return (
    <div role={role} data-tone={tone} className={`flex min-w-0 items-start gap-2 ${className}`}>
      <Icon name={icon} />
      <p className="min-w-0 wrap-anywhere whitespace-pre-wrap">{children}</p>
    </div>
  )
}
