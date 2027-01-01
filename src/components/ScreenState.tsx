import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { useTexts } from '@/integrations/language'
import { texts } from './ScreenState.texts'

export function ScreenWait() {
  const t = useTexts(texts)
  return (
    <main className="mx-auto grid max-w-3xl p-6">
      <Notice tone="wait">{t.loading}</Notice>
    </main>
  )
}

export function ScreenProblem() {
  const t = useTexts(texts)
  return (
    <main className="mx-auto grid max-w-3xl justify-items-start gap-4 p-6">
      <Notice tone="error">{t.notOpened}</Notice>
      <Button type="button" variant="outline" size="lg" onClick={() => window.location.reload()}>
        {t.reload}
      </Button>
    </main>
  )
}
