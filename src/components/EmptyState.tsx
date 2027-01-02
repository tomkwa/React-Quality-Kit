import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/icon'

const pictures = { nothingYet: 'empty', nothingFound: 'search', noSuchRecord: 'unknown' } as const

type Props = { kind: keyof typeof pictures; title: string; children: ReactNode; action?: ReactNode }

export function EmptyState({ kind, title, children, action }: Props) {
  return (
    <div role="status" className="grid justify-items-center gap-2 px-6 py-10 text-center text-muted-foreground">
      <Icon name={pictures[kind]} />
      <p className="font-medium wrap-anywhere text-foreground">{title}</p>
      <p className="max-w-prose wrap-anywhere">{children}</p>
      {action}
    </div>
  )
}
