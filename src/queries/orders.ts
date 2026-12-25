import { skipToken, useMutation, useQuery } from '@tanstack/react-query'
import { api, apiError } from './api'

type Price = { amountCents: number; discountPct: number }

export function useQuote({ amountCents, discountPct }: { amountCents: number | null; discountPct: number }) {
  return useQuery({
    queryKey: ['quote', amountCents, discountPct],
    queryFn:
      amountCents === null
        ? skipToken
        : async ({ signal }) => {
            const { data, error, response } = await api.POST('/orders/quote', {
              body: { amountCents, discountPct },
              signal,
            })
            if (!data) throw apiError(response.status, error)
            return data.amountCents
          },
    placeholderData: (previous) => (amountCents === null ? undefined : previous),
  })
}

export function usePlaceOrder() {
  return useMutation({
    mutationFn: async (order: Price & { orderId: string }) => {
      const { data, error, response } = await api.POST('/orders', { body: order })
      if (!data) throw apiError(response.status, error)
      return data
    },
  })
}
