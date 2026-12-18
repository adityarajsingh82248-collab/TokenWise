import { Check, LockKeyhole } from 'lucide-react'

export default function Progress({ reviewing }) {
  return <ol className="progress" aria-label="Calculation progress">{['Describe Workload', 'Review Details', 'View Savings'].map((label, i) =>
    <li key={label} className={i <= Number(reviewing) ? 'reached' : ''} aria-current={i === Number(reviewing) ? 'step' : undefined}>
      <span className="progress-dot">{i === 0 && reviewing ? <Check size={14}/> : i + 1}</span>
      <span>{label}{i === 2 && <small><LockKeyhole size={10}/> Coming soon</small>}</span>
    </li>)}</ol>
}
