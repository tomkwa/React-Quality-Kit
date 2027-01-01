import { useState } from 'react'
import { useMutation, useMutationState, useQueryClient, type MutationState } from '@tanstack/react-query'
import { ApiError, isRefusal } from './api'

type Step = 'save' | 'repeat' | 'check'
type Attempt<Content> = { id: string; content: Content; step: Step }
type Last<Content, Saved> = MutationState<Saved, Error, Attempt<Content>>
type Save<Content, Saved> = {
  kind: string
  record: string
  action: string
  send: (content: Content, id: string) => Promise<Saved>
  findSaved: (content: Content) => Promise<Saved | null>
  onSaved: (saved: Saved) => Promise<void>
  onRefused: () => Promise<void>
}

const notSaved = 'NOT_SAVED'
const statusesAboutThePerson = [401, 403, 429]

const isDecided = (error: unknown, step: Step | undefined) =>
  isRefusal(error) && (step === 'save' || !statusesAboutThePerson.includes(error.status))

const refusalIn = (error: unknown) => (isRefusal(error) && error.code !== notSaved ? error : null)

function outcomeOf<Content, Saved>({ status, error, variables, data }: Partial<Last<Content, Saved>>) {
  const isSaving = status === 'pending'
  const isUnknown = status === 'error' && !isDecided(error, variables?.step)
  return {
    isSaving,
    isChecking: isSaving && variables?.step === 'check',
    isUnknown,
    isUndecided: isSaving || isUnknown,
    refusal: refusalIn(error),
    saved: data,
    sent: variables?.content,
    unsaved: status === 'success' ? undefined : variables?.content,
  }
}

export function useSave<Content, Saved>({ kind, record, action, send, findSaved, onSaved, onRefused }: Save<Content, Saved>) {
  const client = useQueryClient()
  const mutationKey = ['save', kind, record, action]
  const last = useMutationState<Last<Content, Saved>>({ filters: { mutationKey, exact: true } }).at(-1)
  const savedId = last?.status === 'success' ? last.variables?.id : undefined
  const [savedBefore] = useState(savedId)
  const { mutate } = useMutation({
    mutationKey,
    gcTime: Infinity,
    mutationFn: async ({ id, content, step }: Attempt<Content>) => {
      const saved = step === 'check' ? await findSaved(content) : await send(content, id)
      if (saved === null) throw new ApiError(404, notSaved)
      return saved
    },
    onSuccess: onSaved,
    onError: (failure, { step }) => (isDecided(failure, step) ? onRefused() : undefined),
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
    save: (content: Content, onDone?: () => void) => start({ id: crypto.randomUUID(), content, step: 'save' }, onDone),
    repeat: (onDone?: () => void) => {
      if (last?.variables) start({ ...last.variables, step: 'repeat' }, onDone)
    },
    giveUp: (onDone?: () => void) => {
      if (last?.variables) start({ ...last.variables, step: 'check' }, onDone)
    },
    forget,
  }
}
