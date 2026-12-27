import { useState } from 'react'
import { useMutation, useMutationState, useQueryClient, type MutationState } from '@tanstack/react-query'
import { isRefusal } from './api'

type Attempt<Content> = { id: string; content: Content }
type Last<Content, Saved> = MutationState<Saved, Error, Attempt<Content>>
type Save<Content, Saved> = {
  record: string
  action: string
  send: (content: Content, id: string) => Promise<Saved>
  onSaved: (saved: Saved) => Promise<void>
  readAgain: () => Promise<void>
}

function outcomeOf<Content, Saved>({ status, error, variables, data }: Partial<Last<Content, Saved>>) {
  const refusal = isRefusal(error) ? error : null
  const isSaving = status === 'pending'
  const isUnknown = status === 'error' && refusal === null
  return {
    isSaving,
    isUnknown,
    isUndecided: isSaving || isUnknown,
    refusal,
    saved: data,
    sent: variables?.content,
    unsaved: status === 'success' ? undefined : variables?.content,
  }
}

export function useSave<Content, Saved>({ record, action, send, onSaved, readAgain }: Save<Content, Saved>) {
  const client = useQueryClient()
  const mutationKey = ['save', record, action]
  const last = useMutationState<Last<Content, Saved>>({ filters: { mutationKey, exact: true } }).at(-1)
  const savedId = last?.status === 'success' ? last.variables?.id : undefined
  const [savedBefore] = useState(savedId)
  const { mutate } = useMutation({
    mutationKey,
    gcTime: Infinity,
    mutationFn: ({ id, content }: Attempt<Content>) => send(content, id),
    onSuccess: onSaved,
    onError: (failure) => (isRefusal(failure) ? readAgain() : undefined),
  })
  const forget = () => {
    const attempts = client.getMutationCache()
    for (const attempt of attempts.findAll({ mutationKey, exact: true })) if (attempt.state.status !== 'pending') attempts.remove(attempt)
  }
  const start = (attempt: Attempt<Content>, onDone?: () => void) => {
    if (client.isMutating({ mutationKey, exact: true }) > 0) return
    forget()
    mutate(attempt, { onSuccess: () => onDone?.() })
  }
  return {
    ...outcomeOf(last ?? {}),
    isSavedNow: savedId !== undefined && savedId !== savedBefore,
    save: (content: Content, onDone?: () => void) => start({ id: crypto.randomUUID(), content }, onDone),
    repeat: (onDone?: () => void) => {
      if (last?.variables) start(last.variables, onDone)
    },
    forget,
    giveUp: () => {
      forget()
      readAgain().catch(reportError)
    },
  }
}
