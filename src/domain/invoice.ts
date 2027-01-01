export const invoices = ['issued', 'waiting', 'stuck'] as const

export type Invoice = (typeof invoices)[number]
