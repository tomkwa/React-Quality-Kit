export const timeOf = (at: number) => new Date(at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0)

export function dayAndTime(at: number, now: number) {
  const days = Math.round((midnight(now) - midnight(at)) / 86_400_000)
  const day = ['dzisiaj', 'wczoraj'][days] ?? new Date(at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })
  return `${day}, ${timeOf(at)}`
}
