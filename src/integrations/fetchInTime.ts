const answerLimitMs = 15_000

export function fetchInTime(request: Request) {
  const limit = new AbortController()
  const stop = () => limit.abort()
  setTimeout(stop, answerLimitMs)
  request.signal.addEventListener('abort', stop, { once: true })
  return fetch(request, { signal: limit.signal })
}
