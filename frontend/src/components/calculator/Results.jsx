import { ArrowLeft, ReceiptText } from 'lucide-react'
import { dollars } from '../../utils/workload'

export default function Results({ result, edit }) {
  return <section className="results" aria-labelledby="result-title">
    <div className="result-head"><span className="icon-tile"><ReceiptText size={20}/></span><h2 id="result-title" tabIndex="-1">Current expenditure breakdown</h2></div>
    <p className="muted">Standard text usage in USD. Annual expenditure assumes twelve months at this volume.</p>
    <div className="result-stats">{[['Current monthly expenditure', dollars(result.monthlyCost)], ['Estimated annual expenditure', dollars(result.annualCost)], ['Workloads', result.workloadCount]].map(([label, val]) => <div key={label}><span>{label}</span><strong>{val}</strong></div>)}</div>
    <div className="result-table"><table><caption>Monthly cost by workload</caption><thead><tr>{['Workload', 'Provider / model', 'Input cost', 'Output cost', 'Monthly total'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{result.workloads.map((w, i) => <tr key={i}><th scope="row">{w.name}</th><td>{w.provider}<small>{w.modelName}</small>{w.rateNote && <small>{w.rateNote}</small>}</td>
        <td>{dollars(w.inputCost)}</td><td>{dollars(w.outputCost)}</td><td>{dollars(w.monthlyCost)}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row" colSpan="2">Combined expenditure</th><td>{dollars(result.inputCost)}</td><td>{dollars(result.outputCost)}</td><td>{dollars(result.monthlyCost)}</td></tr></tfoot>
    </table></div>
    <div className="result-end"><button className="button secondary" onClick={edit}><ArrowLeft size={16}/>Edit workloads</button><p className="muted">Personalized savings analysis is coming soon.</p></div>
  </section>
}
