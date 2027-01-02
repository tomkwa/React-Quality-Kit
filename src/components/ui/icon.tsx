import { cn } from "cn"

const paths = {
  check: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-3 10 2 2 4-4",
  warn: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3ZM12 9v4m0 4h.01",
  error: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3 7-6 6m0-6 6 6",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4v6l4 2",
  lock: "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0V7a5 5 0 0 1 10 0v4",
  tick: "m5 12 5 5 9-10",
  close: "M18 6 6 18M6 6l12 12",
  empty: "M4 13h4l2 3h4l2-3h4M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M4 13l3-8h10l3 8",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4",
  unknown: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM9.1 9a3 3 0 0 1 5.8 1c0 2-2.9 3-2.9 3m0 4h.01",
  spinner: "M21 12a9 9 0 1 1-6.219-8.56",
}

function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-icon={name}
      className={cn("size-5 shrink-0 fill-none stroke-current stroke-2", name === "spinner" && "animate-spin")}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export { Icon }
