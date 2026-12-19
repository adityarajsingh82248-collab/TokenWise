import { useEffect, useRef } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChartNoAxesColumn, ChevronDown } from 'lucide-react'
import Progress from '../components/calculator/Progress'
import { count, dollars, percentage } from '../utils/workload'
import './calculator.css'
import './results.css'

const strategyNames = { retain: 'Retain current model', 'model-downgrade': 'Model replacement', 'intelligent-routing': 'Intelligent routing' }

function Overview({ s }) {
  const metrics = [
    ['Current monthly cost', dollars(s.currentMonthlyCost)], ['Optimized monthly cost', dollars(s.optimizedMonthlyCost)],
    ['Potential annual savings', dollars(s.annualSavings)], ['Cost reduction', percentage(s.savingsPercentage)],
  ]
  return <><dl className="savings-metrics">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section className="report-panel comparison"><div><h2>Monthly comparison</h2>
      {[['Current', s.currentMonthlyCost], ['Optimized', s.optimizedMonthlyCost]].map(([label, value]) =>
        <div className="cost-bar" key={label}><div><span>{label}</span><strong>{dollars(value)}</strong></div>
          <div className="track" aria-hidden="true"><i style={{ width: s.currentMonthlyCost ? (value / s.currentMonthlyCost * 100) + '%' : '0%' }}/></div></div>)}</div>
      <dl className="savings-split"><div><dt>Provider savings / month</dt><dd>{dollars(s.providerOptimizationSavings)}</dd></div>
        <div><dt>Cost before Meterline / month</dt><dd>{dollars(s.optimizedMonthlyCostBeforeMeterline)}</dd></div>
        <div><dt>Hypothetical Meterline savings / month</dt><dd>{dollars(s.hypotheticalMeterlineSavings)}</dd></div></dl>
    </section></>
}

function Opportunities({ report, labels }) {
  const names = ids => ids.map(id => labels.get(id) || id).join(', ')
  return <><section className="report-panel"><h2>Applied optimizations</h2>
    {report.optimizationBreakdown.length === 0 && <p>The selected plan retains current pricing.</p>}
    {report.optimizationBreakdown.map((o, i) => <article className="report-item" key={i}><div className="item-heading"><h3>{o.name}</h3>
      <strong>{dollars(o.monthlySavings)} / mo</strong></div><small>{names(o.affectedWorkloads)} · {dollars(o.annualSavings)} per year</small>
      <p>{o.explanation}</p>{o.assumptions.length > 0 && <details><summary>Calculation assumptions</summary><ul>{o.assumptions.map(a => <li key={a}>{a}</li>)}</ul></details>}</article>)}
    </section>
    <section className="report-panel"><h2>Recommendations</h2>
      {!report.topRecommendations.length && <p>No actionable savings opportunities were identified at these rates.</p>}
      {report.topRecommendations.map((r, i) => <article className="report-item" key={i}><div className="item-heading"><h3>{r.title}</h3>
        <strong>{dollars(r.monthlySavings)} / mo</strong></div><small>{names(r.affectedWorkloads)} · {dollars(r.annualSavings)} per year</small>
        <p className="plan-status">{r.includedInSelectedPlan ? 'Included in selected plan' : 'Alternative · excluded from totals'}</p>
        <p>{r.explanation}</p><p>{r.implementationConsiderations.join(' ')} {r.qualityImplications}</p>
        {!!r.mutuallyExclusiveWith.length && <p>Mutually exclusive with {r.mutuallyExclusiveWith.map(t => strategyNames[t] || t).join(', ')} on the same workload.</p>}</article>)}
    </section></>
}

function WorkloadTable({ workloads, labels }) {
  return <section className="report-panel"><h2>Workload breakdown</h2><div className="result-table" tabIndex="0" role="region" aria-label="Monthly workload costs">
    <table><thead><tr>{['Workload','Current model','Selected allocation','Current / mo','Optimized / mo','Savings / mo','Reduction'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{workloads.map(w => <tr key={w.workloadId}><th scope="row">{labels.get(w.workloadId)}</th><td>{w.originalModelId}<small>{w.originalProvider}</small></td>
      <td>{strategyNames[w.selectedStrategy]}{w.selectedAllocation.map(a => <small key={a.modelId}>{a.modelId} · {count(a.monthlyRequests)} requests</small>)}</td>
      <td>{dollars(w.currentMonthlyCost)}</td><td>{dollars(w.optimizedMonthlyCost)}</td><td>{dollars(w.monthlySavings)}</td><td>{percentage(w.savingsPercentage)}</td></tr>)}</tbody></table>
  </div></section>
}

export default function Results() {
  const { rows, report } = useOutletContext()
  const title = useRef(null)
  useEffect(() => { title.current?.focus() }, [])
  if (!report) return <main id="main" className="wrap calc-shell"><section className="state-panel"><ChartNoAxesColumn size={24}/>
    <h1 ref={title} tabIndex="-1">No current savings report</h1><p>Review your workloads and run an estimate to see results for this draft.</p>
    <Link className="button" to="/calculator">Open calculator <ArrowRight size={16}/></Link></section></main>
  const s = report.summary
  const labels = new Map(report.workloads.map(w => [w.workloadId, rows.find(r => r.key === w.clientId)?.name || w.workloadId]))
  return <main className="wrap calc-shell report-shell" id="main"><Link to="/calculator" className="back-link"><ArrowLeft size={14}/>Edit workloads</Link>
    <h1 tabIndex="-1" ref={title}>Savings report</h1><p className="calc-intro">Estimated costs for your monthly workload. Actual savings depend on usage, pricing and model performance.</p>
    <Progress step={2}/><Overview s={s}/>
    {(s.currentMonthlyCost < 50 || s.monthlySavings === 0) && <aside className="report-note">Your workload may already be cost-efficient. Future pricing changes could create additional opportunities.</aside>}
    {s.currentMonthlyCost > 1000 && <aside className="report-note"><h2>Enterprise cost optimization</h2><p>At this spend, committed capacity may be worth evaluating. Meterline’s enterprise offer is hypothetical. Eligibility and compatibility would need to be established for your workload.</p></aside>}
    <Opportunities report={report} labels={labels}/><WorkloadTable workloads={report.workloads} labels={labels}/>
    <details className="report-panel report-details"><summary>Assumptions and limitations <ChevronDown size={18}/></summary>
      <p>Latest catalog verification: {report.metadata.pricingVersion}. Methodology v{report.metadata.methodologyVersion}. Annual estimates assume twelve identical months.</p>
      <p>Task quality tiers are estimates. Evaluate production migrations on your own requests. The routing scenario assumes 25% of requests can use a cheaper eligible model.</p>
      <p>Prefix length and cache-hit rate are separate. The default 50% hit scenario accounts for cold writes and retention. Batch processing can add latency. Unverified pricing combinations are excluded.</p>
      <p>Meterline’s 20% capacity discount is hypothetical. The public calculator has no confirmed eligible pool and applies zero capacity savings.</p>
      <ul>{[...new Set([...report.assumptions, ...report.warnings])].map(note => <li key={note}>{note}</li>)}</ul>
    </details></main>
}
