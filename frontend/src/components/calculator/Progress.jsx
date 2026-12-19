import { Check } from 'lucide-react'

export default function Progress({ step = 0 }) {
  return <ol className="progress" aria-label="Calculation progress">{['Describe Workload', 'Review Details', 'View Savings'].map((label, i) =>
    <li key={label} className={i <= step ? 'reached' : ''} aria-current={i === step ? 'step' : undefined}>
      <span className="progress-dot">{i < step ? <Check size={14}/> : i + 1}</span>
      <span>{label}</span>
    </li>)}</ol>
}
