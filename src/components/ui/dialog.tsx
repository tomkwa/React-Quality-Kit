import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { useTexts } from "@/integrations/language"
import { useKeptFocus } from "@/integrations/useKeptFocus"
import { texts } from "./dialog.texts"

function showFocused(isOpen: boolean) {
  if (!isOpen) requestAnimationFrame(() => document.activeElement?.scrollIntoView({ block: "nearest" }))
}

function Dialog({
  open,
  onClose,
  title,
  footer,
  finalFocus = true,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  footer: React.ReactNode
  finalFocus?: true | React.RefObject<HTMLElement | null>
  children: React.ReactNode
}) {
  const t = useTexts(texts)
  const keepFocus = useKeptFocus()
  return (
    <DialogPrimitive.Root open={open} disablePointerDismissal onOpenChange={(isOpen) => !isOpen && onClose()} onOpenChangeComplete={showFocused}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-foreground/50 dark:bg-background/80" />
        <DialogPrimitive.Popup
          ref={keepFocus}
          data-slot="dialog"
          finalFocus={finalFocus}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2.5rem)] w-[calc(100%-2.5rem)] max-w-135 -translate-1/2 flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-2xl ring-1 ring-foreground/10 outline-none"
        >
          <DialogPrimitive.Title className="flex min-h-16 shrink-0 items-center border-b py-3 pr-16 pl-5 text-lg font-semibold">
            {title}
          </DialogPrimitive.Title>
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 py-4">{children}</div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2.5 border-t bg-muted/50 px-5 py-3.5">{footer}</div>
          <DialogPrimitive.Close
            aria-label={t.close}
            render={<Button variant="ghost" className="absolute top-2.5 right-3 size-11" />}
          >
            <Icon name="close" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

const DialogDescription = DialogPrimitive.Description

export { Dialog, DialogDescription }
