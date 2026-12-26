import { cn } from "cn"

const paths = {
  check: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-3 10 2 2 4-4",
  warn: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4m0 4h.01",
  info: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 14v-4m0-4h.01",
  error: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3 7-6 6m0-6 6 6",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4v6l4 2",
  close: "M18 6 6 18M6 6l12 12",
  spinner: "M21 12a9 9 0 1 1-6.219-8.56",
}

function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("size-5 shrink-0 fill-none stroke-current stroke-2", name === "spinner" && "animate-spin")}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export { Icon }
