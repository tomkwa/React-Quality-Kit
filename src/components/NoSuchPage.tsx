import { Link } from '@tanstack/react-router'
import { useTexts } from '@/integrations/language'
import { useMenu } from '@/integrations/useMenu'
import { texts } from './NoSuchPage.texts'

export function NoSuchPage() {
  const t = useTexts(texts)
  const menu = useMenu()
  const start = menu.find(({ to }) => to === '/') ?? menu[0]
  return (
    <main className="mx-auto grid max-w-3xl justify-items-start gap-4 p-6">
      <h1 className="text-xl font-semibold">{t.title}</h1>
      {start && (
        <Link to={start.to} className="flex min-h-11 items-center underline underline-offset-4">
          {t.toStart}
        </Link>
      )}
    </main>
  )
}
