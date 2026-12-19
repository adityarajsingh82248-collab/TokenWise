import { ArrowLeft, ArrowRight } from 'lucide-react'
import { count, percentage } from '../../utils/workload'

export default function Review({ rows, catalog, edit, submit, busy, retry }) {
  return <section aria-labelledby="review-title"><h2 className="review-title" id="review-title" tabIndex="-1">Review your workloads</h2>
    {rows.map((w, i) => <article className="work-card" key={w.key}>
      <div className="work-head"><h3>{w.name}</h3><button className="text-link" onClick={() => edit(i)} disabled={!!busy}>Edit workload {i + 1}</button></div>
      <dl className="review-grid">{[
        ['Provider / model', w.provider + ' / ' + (catalog.models.find(m => m.id === w.modelId)?.name || w.modelId)],
        ['Monthly requests', count(Number(w.monthlyRequests))], ['Average input tokens', count(Number(w.averageInputTokens))],
        ['Average output tokens', count(Number(w.averageOutputTokens))], ['Task', w.taskType], ['Quality', w.qualityRequirement],
        ['Repeated prefix', percentage(Number(w.repeatedPrefixPercent))], ['Batch-compatible requests', percentage(Number(w.batchCompatiblePercent))],
      ].map(([label, val]) => <div key={label}><dt>{label}</dt><dd>{val}</dd></div>)}</dl>
    </article>)}
    <div className="form-actions"><button type="button" className="back-link" disabled={!!busy} onClick={() => edit(0)}><ArrowLeft size={15}/> Edit details</button>
      <button className="button" disabled={!!busy} onClick={() => submit('optimize')}>{busy === 'optimize' ? 'Finding savings…' : retry ? 'Retry Find My Savings' : 'Find My Savings'}<ArrowRight size={16}/></button></div>
  </section>
}
