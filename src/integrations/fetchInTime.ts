const answerLimitMs = 15_000

export async function fetchInTime(request: Request) {
  request.signal.throwIfAborted()
  const limit = new AbortController()
  const stop = () => limit.abort()
  const timer = setTimeout(stop, answerLimitMs)
  request.signal.addEventListener('abort', stop)
  try {
    const response = await fetch(request, { signal: limit.signal })
    await response.clone().arrayBuffer()
    return response
  } finally {
    clearTimeout(timer)
    request.signal.removeEventListener('abort', stop)
  }
}
