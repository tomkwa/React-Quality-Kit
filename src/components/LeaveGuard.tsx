import { Button } from '@/components/ui/button'
import { Dialog, DialogDescription } from '@/components/ui/dialog'
import { useTexts } from '@/integrations/language'
import { useLeaveBlocker } from '@/integrations/useLeaveBlocker'
import { texts } from './LeaveGuard.texts'

export function LeaveGuard({ isUnsafe, warning }: { isUnsafe: boolean; warning: string }) {
  const t = useTexts(texts)
  const leaving = useLeaveBlocker(isUnsafe)
  const stay = () => leaving.reset?.()
  return (
    <Dialog
      open={leaving.status === 'blocked'}
      onClose={stay}
      title={t.title}
      footer={
        <>
          <Button type="button" variant="outline" size="lg" onClick={stay}>
            {t.stay}
          </Button>
          <Button type="button" variant="destructive" size="lg" onClick={() => leaving.proceed?.()}>
            {t.leave}
          </Button>
        </>
      }
    >
      <DialogDescription>{isUnsafe ? warning : t.justSaved}</DialogDescription>
    </Dialog>
  )
}
