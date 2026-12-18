const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

async function request(path, options) {
  let response
  try {
    response = await fetch(base + path, options)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Could not reach the pricing API. Check your connection and try again.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) {
    const error = new Error(body?.error?.message || 'The pricing API is unavailable. Please try again.')
    error.issues = body?.error?.issues || []
    throw error
  }
  return body
}

export const getCatalog = signal => request('/models', { signal })
export const calculateCurrentCosts = workloads => request('/calculate', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(workloads),
})
