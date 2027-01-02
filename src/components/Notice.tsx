import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/icon'

const looks = {
  saved: { icon: 'check', role: 'status', text: 'text-good', box: 'bg-good-soft' },
  good: { icon: 'check', role: 'status', text: 'text-good', box: 'bg-good-soft' },
  stopped: { icon: 'warn', role: 'status', text: 'text-warn', box: 'bg-warn-soft' },
  wait: { icon: 'spinner', role: 'status', text: 'text-muted-foreground', box: 'bg-muted' },
  warn: { icon: 'warn', role: 'alert', text: 'text-warn', box: 'bg-warn-soft' },
  error: { icon: 'error', role: 'alert', text: 'text-destructive', box: 'bg-destructive-soft' },
} as const

export type Tone = keyof typeof looks

export function Notice({ tone, title, children }: { tone: Tone; title?: string; children: ReactNode }) {
  const { icon, role, text, box } = looks[tone]
  return (
    <div role={role} data-tone={tone} className={`flex min-w-0 items-start gap-2 ${text} ${title ? `rounded-lg px-4 py-3 ${box}` : ''}`}>
      <Icon name={icon} />
      <div className="grid min-w-0 gap-1">
        {title && <p className="font-medium wrap-anywhere">{title}</p>}
        <p className="min-w-0 wrap-anywhere whitespace-pre-wrap">{children}</p>
      </div>
    </div>
  )
}
