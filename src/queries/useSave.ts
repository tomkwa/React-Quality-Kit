import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { isRefusal } from './api'

type Attempt<Content> = { id: string; content: Content }
type Save<Content, Saved> = {
  record: string
  action: string
  send: (content: Content, id: string) => Promise<Saved>
  onSaved: (saved: Saved) => Promise<void>
  onRefused: () => Promise<void>
}

export function useSave<Content, Saved>({ record, action, send, onSaved, onRefused }: Save<Content, Saved>) {
  const client = useQueryClient()
  const mutationKey = ['save', record, action]
  const isSaving = useIsMutating({ mutationKey }) > 0
  const { mutate, reset, status, error, variables, data } = useMutation({
    mutationKey,
    mutationFn: ({ id, content }: Attempt<Content>) => send(content, id),
    onSuccess: onSaved,
    onError: (failure) => (isRefusal(failure) ? onRefused() : undefined),
  })
  const start = (attempt: Attempt<Content>, onDone: () => void) => {
    if (client.isMutating({ mutationKey }) === 0) mutate(attempt, { onSuccess: onDone })
  }
  return {
    isSaving,
    isUnknown: status === 'error' && !isRefusal(error),
    refusal: isRefusal(error) ? error : null,
    saved: data,
    sent: variables?.content,
    save: (content: Content, onDone: () => void) => start({ id: crypto.randomUUID(), content }, onDone),
    repeat: (onDone: () => void) => {
      if (variables) start(variables, onDone)
    },
    reset,
  }
}
