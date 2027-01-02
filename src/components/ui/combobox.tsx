import * as React from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"
import { cn } from "cn"
import { Input } from "@/components/ui/input"

type Option = { id: string; name: string; detail?: string }

function Combobox({
  text,
  onTextChange,
  options,
  isStale = false,
  message = null,
  onChoose,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type" | "value" | "defaultValue" | "onChange" | "onKeyDown"> & {
  text: string
  onTextChange: (text: string) => void
  options: readonly Option[]
  isStale?: boolean
  message?: string | null
  onChoose: (id: string) => void
}) {
  const [isAsked, setIsAsked] = React.useState(false)
  return (
    <ComboboxPrimitive.Root
      items={options}
      filter={null}
      value={null}
      onValueChange={(option: Option | null) => option && onChoose(option.id)}
      itemToStringLabel={(option: Option) => option.name}
      inputValue={text}
      onInputValueChange={(typed, { reason }) => reason === "input-change" && onTextChange(typed)}
      open={isAsked && (options.length > 0 || message !== null)}
      onOpenChange={setIsAsked}
      autoHighlight
    >
      <ComboboxPrimitive.Input
        render={<Input autoComplete="off" />}
        {...props}
        onKeyDown={(event) => {
          if (event.key === "Enter" && isStale) event.preventBaseUIHandler()
        }}
      />
      <ComboboxPrimitive.Portal>
        <ComboboxPrimitive.Positioner sideOffset={4} align="start" className="z-50 outline-none">
          <ComboboxPrimitive.Popup
            data-slot="combobox"
            className="max-h-[min(20rem,var(--available-height))] w-(--anchor-width) max-w-(--available-width) min-w-72 overflow-y-auto overscroll-contain rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10"
          >
            <ComboboxPrimitive.Status className={cn(message && "px-2 py-1.5 text-muted-foreground")}>{message}</ComboboxPrimitive.Status>
            <ComboboxPrimitive.List aria-busy={isStale} className="aria-busy:opacity-60">
              {(option: Option) => (
                <ComboboxPrimitive.Item
                  key={option.id}
                  value={option}
                  disabled={isStale}
                  className="flex min-h-9 cursor-default flex-col justify-center rounded-md px-2 py-1.5 outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:min-h-11"
                >
                  <span className="min-w-0 wrap-anywhere">{option.name}</span>
                  {option.detail && <span className="text-muted-foreground tabular-nums">{option.detail}</span>}
                </ComboboxPrimitive.Item>
              )}
            </ComboboxPrimitive.List>
          </ComboboxPrimitive.Popup>
        </ComboboxPrimitive.Positioner>
      </ComboboxPrimitive.Portal>
    </ComboboxPrimitive.Root>
  )
}

export { Combobox }
