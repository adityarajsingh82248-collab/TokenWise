import { useEffect, useState } from 'react'
import { getCatalog } from '../services/api'

export function useCatalog() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ loading: true })
  useEffect(() => {
    const controller = new AbortController()
    setState({ loading: true })
    getCatalog(controller.signal).then(catalog => {
      if (!controller.signal.aborted) setState({ catalog })
    }).catch(error => {
      if (!controller.signal.aborted) setState({ error: error.message })
    })
    return () => controller.abort()
  }, [attempt])
  return { ...state, retry: () => setAttempt(n => n + 1) }
}
