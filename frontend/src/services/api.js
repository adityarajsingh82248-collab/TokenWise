const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

async function request(path, options) {
  let response
  try {
    response = await fetch(base + path, options)
  } catch (error) {
    if (options?.signal?.aborted) throw options.signal.reason || error
    throw new Error('Could not reach the pricing API. Check your connection and try again.')
  }
  const body = await response.json().catch(() => null)
  if (options?.signal?.aborted) throw options.signal.reason
  if (!response.ok || !body) {
    const error = new Error(body?.error?.message || 'The pricing API is unavailable. Please try again.')
    error.issues = body?.error?.issues || []
    throw error
  }
  return body
}

export const getCatalog = signal => request('/models', { signal })
export const calculateCurrentCosts = (workloads, signal) => request('/calculate', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(workloads), signal,
})

export async function optimizeWorkloads(workloads, signal) {
  const timeout = AbortSignal.timeout(30000)
  try {
    return await request('/optimize', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workloads), signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  } catch (error) {
    if (timeout.aborted) throw new Error('The estimate took longer than 30 seconds. Please try again.')
    throw error
  }
}
