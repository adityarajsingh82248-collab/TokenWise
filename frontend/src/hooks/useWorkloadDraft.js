import { useEffect, useState } from 'react'
import { emptyWorkload } from '../utils/workload'

const storageKey = 'tokenwise.workloads.v1'

function restore() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === null) return { rows: [emptyWorkload()] }
    const parsed = JSON.parse(saved)
    if (!Array.isArray(parsed)) throw new Error('Invalid draft')
    const rows = parsed.map(item => {
      if (!item || typeof item !== 'object') throw new Error('Invalid workload')
      const row = emptyWorkload()
      for (const field of Object.keys(row)) {
        if (field !== 'key' && ['number', 'string'].includes(typeof item[field])) row[field] = String(item[field])
      }
      return row
    })
    return { rows }
  } catch {
    return { rows: [emptyWorkload()], notice: 'Your saved draft could not be restored. You can enter a new workload.' }
  }
}

export function useWorkloadDraft() {
  const [initial] = useState(restore)
  const [rows, setRows] = useState(initial.rows)
  const [notice, setNotice] = useState(initial.notice)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rows))
    } catch {
      setNotice('Browser storage is unavailable. Your edits will last for this session.')
    }
  }, [rows])
  return { rows, setRows, notice }
}
