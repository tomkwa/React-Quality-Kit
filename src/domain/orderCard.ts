export type OrderTab = 'note' | 'history'

export const cardOf = ({ tab }: Record<string, unknown>): { tab?: OrderTab | undefined } => ({ tab: tab === 'history' ? tab : undefined })
