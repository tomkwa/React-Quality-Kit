import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

export const colors = {
  quiet: 'text-muted-foreground',
  good: 'font-medium text-green-900',
  warn: 'border-amber-300 bg-amber-50 text-amber-900',
  info: 'border-sky-300 bg-sky-50 text-sky-900',
  error: 'border-red-300 bg-red-50 text-red-900',
}
const icons = { quiet: null, good: 'check', warn: 'warn', info: 'info', error: 'error' } as const

export function Sign({ icon, tone }: { icon?: ComponentProps<typeof Icon>['name'] | undefined; tone: keyof typeof icons }) {
  const name = icon ?? icons[tone]
  return name && <Icon name={name} />
}

export const Action = (props: ComponentProps<typeof Button>) => <Button type="button" variant="outline" className="h-11 px-4" {...props} />
