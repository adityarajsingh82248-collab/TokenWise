import { useEffect, useState } from 'react'
import { emptyWorkload } from '../utils/workload'

const storageKey = 'tokenwise.workloads.v1'

function restore() {
  const fresh = () => ({ rows: [emptyWorkload()], revision: crypto.randomUUID() })
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw === null) return fresh()
    const saved = JSON.parse(raw)
    const legacy = Array.isArray(saved)
    if (!legacy && (saved?.version !== 2 || !Array.isArray(saved.rows) || typeof saved.revision !== 'string')) throw Error()
    const keys = new Set()
    const rows = (legacy ? saved : saved.rows).map(item => {
      if (!item || typeof item !== 'object') throw Error()
      const row = emptyWorkload()
      if (typeof item.key === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(item.key) && !keys.has(item.key)) row.key = item.key
      keys.add(row.key)
      for (const field of Object.keys(row)) {
        if (field !== 'key' && ['number', 'string'].includes(typeof item[field])) row[field] = String(item[field])
      }
      return row
    })
    return { rows, revision: legacy ? crypto.randomUUID() : saved.revision }
  } catch {
    return { ...fresh(), notice: 'Your saved draft could not be restored. You can enter a new workload.' }
  }
}

export function useWorkloadDraft() {
  const [draft, setDraft] = useState(restore)
  const [storageNotice, setStorageNotice] = useState('')
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 2, rows: draft.rows, revision: draft.revision }))
    } catch {
      setStorageNotice('Browser storage is unavailable. Your draft lasts until this page is refreshed.')
    }
  }, [draft])
  useEffect(() => {
    const sync = event => {
      if (event.storageArea === localStorage && (event.key === storageKey || event.key === null)) setDraft(restore())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return { ...draft, notice: storageNotice || draft.notice, setRows: rows => setDraft({ rows, revision: crypto.randomUUID() }) }
}
