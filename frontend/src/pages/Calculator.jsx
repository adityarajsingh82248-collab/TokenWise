import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardList, Info, Plus, Sparkles } from 'lucide-react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { useCatalog } from '../hooks/useCatalog'
import { calculateCurrentCosts, optimizeWorkloads } from '../services/api'
import { emptyWorkload, toPayload, workloadErrors, optimizationErrors } from '../utils/workload'
import Review from '../components/calculator/Review'
import WorkloadCard from '../components/calculator/WorkloadCard'
import Progress from '../components/calculator/Progress'
import Results from '../components/calculator/Results'
import './calculator.css'

function Basis() {
  return <aside className="basis"><BookOpen size={19}/><h2>Calculation basis</h2>
    <p>Monthly usage is priced at each model’s published input and output rates.</p>
    <dl><div><dt>Currency</dt><dd>USD</dd></div><div><dt>Pricing unit</dt><dd>1M tokens</dd></div><div><dt>Billing period</dt><dd>Monthly</dd></div></dl>
    <p className="basis-note"><Info size={15}/>Savings estimates compare eligible model, cache and batch options against standard pricing.</p>
    <Link className="text-link" to="/#methodology">Read methodology <ArrowRight size={14}/></Link>
  </aside>
}

function IntakeTabs() {
  return <div className="intake-tabs" aria-label="Input method">
    <span><ClipboardList size={16}/>Manual input</span><button type="button" disabled><Sparkles size={15}/>AI intake <small>Coming soon</small></button>
  </div>
}

export default function Calculator() {
  const { rows, setRows, notice, revision, acceptReport } = useOutletContext()
  const navigate = useNavigate()
  const { catalog, error, retry, loading } = useCatalog()
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')
  const [reviewRevision, setReviewRevision] = useState(null)
  const reviewing = reviewRevision === revision
  const active = useRef(null)
  const [result, setResult] = useState(null)
  const pendingFocus = useRef(null)
  const addRef = useRef(null)

  useEffect(() => {
    if (result) document.getElementById('result-title')?.focus()
    else if (reviewing) document.getElementById('review-title')?.focus()
    else if (pendingFocus.current) {
      const target = document.getElementById(pendingFocus.current) || addRef.current
      target?.focus()
      pendingFocus.current = null
    }
  }, [rows, result, reviewing])

  useEffect(() => {
    setBusy('')
    setResult(null)
    return () => { active.current?.abort(); active.current = null }
  }, [revision])

  function changeRows(next) {
    setRows(next)
    setErrors({})
    setMessage('')
  }

  function update(key, field, value) {
    changeRows(rows.map(row => row.key === key ? { ...row, [field]: value, ...(field === 'provider' ? { modelId: '' } : {}) } : row))
  }

  function showErrors(issues, summary) {
    setErrors(issues)
    setMessage(summary)
    const path = Object.keys(issues)[0]
    if (path) document.querySelector('[data-path="' + CSS.escape(path) + '"]')?.focus()
  }

  function review(event) {
    event.preventDefault()
    const issues = optimizationErrors(rows, catalog)
    if (Object.keys(issues).length) return showErrors(issues, issues.workloads || 'Review the highlighted fields.')
    setMessage('')
    setReviewRevision(revision)
  }

  function edit(index) {
    pendingFocus.current = rows[index]?.key + '-name'
    setReviewRevision(null)
    setMessage('')
  }

  async function submit(action) {
    if (active.current || !rows.length) return
    const issues = action === 'optimize' ? optimizationErrors(rows, catalog) : workloadErrors(rows, catalog)
    if (Object.keys(issues).length) return showErrors(issues, issues.workloads || 'Review the highlighted fields.')
    const controller = new AbortController()
    active.current = controller
    setBusy(action)
    setMessage('')
    try {
      if (action === 'optimize') {
        const response = await optimizeWorkloads(rows.map(row => ({ ...toPayload(row), id: row.key })), controller.signal)
        if (controller.signal.aborted) return
        acceptReport(response)
        navigate('/results')
      } else {
        const costs = await calculateCurrentCosts(rows.map(toPayload), controller.signal)
        if (!controller.signal.aborted) setResult(costs)
      }
    } catch (failure) {
      if (controller.signal.aborted) return
      const fields = Object.fromEntries((failure.issues || []).map(issue => [issue.path.join('.'), issue.message]))
      if (reviewing && Object.keys(fields).length) {
        const [index, field] = Object.keys(fields)[0].split('.')
        pendingFocus.current = rows[index]?.key + '-' + field
        setReviewRevision(null)
      }
      showErrors(fields, Object.values(fields)[0] || failure.message)
    } finally {
      if (active.current === controller) { active.current = null; setBusy('') }
    }
  }

  return <main id="main" className="wrap calc-shell">
    <Link className="back-link" to="/"><ArrowLeft size={14}/>Back to overview</Link>
    <h1>Workload calculator</h1><p className="calc-intro">Measure your current LLM expenditure with verified model pricing.</p>
    <Progress step={reviewing ? 1 : 0}/>
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading && <p className="state-panel" role="status">Loading verified model pricing…</p>}
    {error && <div className="state-panel" role="alert"><p>{error}</p><button className="button secondary" onClick={retry}>Retry pricing request</button></div>}
    {catalog && (result ? <Results result={result} edit={() => { pendingFocus.current = rows[0]?.key + '-name'; setResult(null) }}/> :
      <div className="calc-layout">{reviewing ? <div aria-busy={!!busy}>
        <Review {...{ rows, catalog, edit, submit, busy }} retry={!!message}/>
        {busy && <p role="status" className="muted">Comparing eligible pricing strategies…</p>}
        {message && <p className="error-box" role="alert">{message}</p>}
      </div> : <form noValidate onSubmit={review} aria-busy={!!busy}><IntakeTabs/>
        <fieldset disabled={busy} className="workload-list"><legend className="sr-only">Monthly workloads</legend>
          {rows.map((row, index) => <WorkloadCard key={row.key} {...{ row, index, catalog, errors }}
            onChange={(field, value) => update(row.key, field, value)}
            remove={() => { pendingFocus.current = (rows[index+1] || rows[index-1])?.key + '-name'; changeRows(rows.filter(w => w.key !== row.key)) }}/>)}
          {!rows.length && <div className="state-panel"><ClipboardList size={25}/><h2>No workloads yet</h2><p>Add a workload to start your estimate.</p></div>}
          <button type="button" className="add-work" ref={addRef} disabled={rows.length >= catalog.maxWorkloads}
            onClick={() => { const added = emptyWorkload(); pendingFocus.current = added.key + '-name'; changeRows([...rows, added]) }}><Plus size={16}/>{rows.length >= catalog.maxWorkloads ? 'Workload limit reached' : 'Add workload'}</button>
        </fieldset>
        {message && <p className="error-box" role="alert">{message}</p>}
        <div className="form-actions"><button type="button" className="button secondary" disabled={!rows.length || !!busy} onClick={() => submit('calculate')}>{busy ? 'Calculating…' : 'Calculate Current Costs'}</button>
          <button className="button" disabled={!rows.length || !!busy}>Review Details <ArrowRight size={16}/></button></div>
      </form>}<div><Basis/><p className="draft-hint"><Check size={14}/>{notice ? 'Draft storage notice above' : 'Draft saved in this browser'}</p></div></div>)}
  </main>
}
