import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useWorkloadDraft } from '../../hooks/useWorkloadDraft'
import { clearReport, readReport, saveReport } from '../../utils/report'

export default function CalculatorWorkspace() {
  const draft = useWorkloadDraft()
  const [saved, setSaved] = useState(() => ({ revision: draft.revision, report: readReport(draft.revision) }))
  function setRows(rows) {
    clearReport()
    setSaved(null)
    draft.setRows(rows)
  }
  function acceptReport(response) {
    setSaved({ report: saveReport(response, draft.revision), revision: draft.revision })
  }
  return <Outlet context={{ ...draft, setRows, acceptReport, report: saved?.revision === draft.revision ? saved.report : null }}/>
}
