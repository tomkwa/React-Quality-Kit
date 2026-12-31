import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'

export const ScreenWait = () => (
  <main className="mx-auto grid max-w-3xl p-6">
    <Notice tone="wait">Wczytuję…</Notice>
  </main>
)

export const ScreenProblem = () => (
  <main className="mx-auto grid max-w-3xl justify-items-start gap-4 p-6">
    <Notice tone="error">Nie udało się otworzyć tego ekranu.</Notice>
    <Button type="button" variant="outline" size="lg" onClick={() => window.location.reload()}>
      Wczytaj stronę ponownie
    </Button>
  </main>
)
