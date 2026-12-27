import { useMutation, useMutationState, useQueryClient, type MutationState } from '@tanstack/react-query'
import { isRefusal } from './api'

type Attempt<Content> = { id: string; content: Content }
type Last<Content, Saved> = MutationState<Saved, Error, Attempt<Content>>
type Save<Content, Saved> = {
  record: string
  action: string
  send: (content: Content, id: string) => Promise<Saved>
  onSaved: (saved: Saved) => Promise<void>
  onRefused: () => Promise<void>
}

function outcomeOf<Content, Saved>({ status, error, variables, data }: Partial<Last<Content, Saved>>) {
  const refusal = isRefusal(error) ? error : null
  return {
    isSaving: status === 'pending',
    isUnknown: status === 'error' && refusal === null,
    refusal,
    saved: data,
    sent: variables?.content,
    unsaved: status === 'success' ? undefined : variables?.content,
  }
}

export function useSave<Content, Saved>({ record, action, send, onSaved, onRefused }: Save<Content, Saved>) {
  const client = useQueryClient()
  const mutationKey = ['save', record, action]
  const last = useMutationState<Last<Content, Saved>>({ filters: { mutationKey, exact: true } }).at(-1)
  const { mutate } = useMutation({
    mutationKey,
    gcTime: Infinity,
    mutationFn: ({ id, content }: Attempt<Content>) => send(content, id),
    onSuccess: onSaved,
    onError: (failure) => (isRefusal(failure) ? onRefused() : undefined),
  })
  const reset = () => {
    const attempts = client.getMutationCache()
    for (const attempt of attempts.findAll({ mutationKey, exact: true })) if (attempt.state.status !== 'pending') attempts.remove(attempt)
  }
  const start = (attempt: Attempt<Content>, onDone: () => void) => {
    if (client.isMutating({ mutationKey, exact: true }) > 0) return
    reset()
    mutate(attempt, { onSuccess: onDone })
  }
  return {
    ...outcomeOf(last ?? {}),
    save: (content: Content, onDone: () => void) => start({ id: crypto.randomUUID(), content }, onDone),
    repeat: (onDone: () => void) => {
      if (last?.variables) start(last.variables, onDone)
    },
    reset,
  }
}
