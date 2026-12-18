import { Activity, ArrowDownRight, Boxes, ChartNoAxesColumnIncreasing, Layers2 } from 'lucide-react'

const months = [
  ['Jan', 1500, 800], ['Feb', 1770, 870], ['Mar', 1630, 780],
  ['Apr', 2050, 910], ['May', 2220, 940], ['Jun', 2400, 960],
]

function SpendChart() {
  return <div className="spend-chart" role="img" aria-label="Illustrative monthly costs. June falls from 2,400 dollars to 960 dollars with optimization.">
    <div className="y-axis"><span>$3k</span><span>$2k</span><span>$1k</span><span>$0</span></div>
    <div className="plot"><div className="grid-lines">{[0,1,2,3].map(line => <i key={line}/>)}</div>
      {months.map(([month, current, optimized]) => <div className="bar-group" key={month}>
        <i className="bar current" style={{ height: current / 30 + '%' }}/><i className="bar optimized" style={{ height: optimized / 30 + '%' }}/>
        <span>{month}</span></div>)}
    </div>
  </div>
}

export default function ExampleReport() {
  return <aside className="report" aria-label="Illustrative cost optimization report">
    <div className="report-header"><span className="flex items-center gap-2"><Activity size={16}/> Cost overview</span><span className="example-label">Illustrative example</span></div>
    <div className="report-body">
      <div className="report-kicker"><span className="tiny-square"/> Potential annual savings</div>
      <div className="report-value">$17,280<span className="reduction"><ArrowDownRight size={14}/>60%</span></div>
      <div className="chart-head"><span>Monthly spend</span><div className="legend"><span>Current</span><span>Optimized</span></div></div>
      <SpendChart/>
      <div className="report-metrics"><div>Current monthly<strong>$2,400</strong></div><div>Optimized monthly<strong>$960</strong></div></div>
    </div>
    <div className="report-foot"><ChartNoAxesColumnIncreasing size={15}/><span>Techniques</span><b><Boxes size={12}/> Model selection</b><b><Layers2 size={12}/> Caching</b></div>
  </aside>
}
