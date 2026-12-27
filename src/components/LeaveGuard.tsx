import { Button } from '@/components/ui/button'
import { Dialog, DialogDescription } from '@/components/ui/dialog'
import { useLeaveBlocker } from '@/integrations/useLeaveBlocker'

export function LeaveGuard({ isUnsafe, warning }: { isUnsafe: boolean; warning: string }) {
  const leaving = useLeaveBlocker(isUnsafe)
  const stay = () => leaving.reset?.()
  return (
    <Dialog
      open={leaving.status === 'blocked'}
      onClose={stay}
      title="Wyjść z tego ekranu?"
      footer={
        <>
          <Button type="button" variant="outline" size="lg" onClick={stay}>
            Zostań
          </Button>
          <Button type="button" variant="destructive" size="lg" onClick={() => leaving.proceed?.()}>
            Wyjdź
          </Button>
        </>
      }
    >
      <DialogDescription>{isUnsafe ? warning : 'Zapis właśnie się skończył. Zostań, żeby zobaczyć wynik.'}</DialogDescription>
    </Dialog>
  )
}
