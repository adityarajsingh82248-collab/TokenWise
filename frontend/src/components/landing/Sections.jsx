import { ArrowRight, Boxes, CalendarClock, ChartColumn, ChevronDown, ClipboardList, Cpu, GitBranch, Layers, ScanSearch } from 'lucide-react'

const steps = [
  [ClipboardList, 'Describe your AI workload', 'Add your models, monthly requests and average token counts.'],
  [ChartColumn, 'Analyse your expenditure', 'See monthly and annual costs at verified provider rates.'],
  [ScanSearch, 'Discover potential savings', 'Review eligible savings and compare the selected plan with alternative model strategies.'],
]
const techniques = [
  [Cpu, 'Model optimization', 'Match model capability to the difficulty of a task. Smaller models can be a better fit for routine requests.'],
  [Layers, 'Prompt caching', 'Reuse common instructions or context when a provider offers a lower price for cached input.'],
  [Boxes, 'Batch processing', 'Group requests that can wait and submit them through a provider’s asynchronous batch service.'],
  [GitBranch, 'Intelligent routing', 'Send each request to a model suited to its complexity, latency needs and quality requirements.'],
  [CalendarClock, 'Committed capacity', 'For predictable volume, compare reserved throughput agreements with usage-based billing.'],
]
const faqs = [
  ['How does TokenWise work?', 'Describe one or more workloads. TokenWise multiplies your monthly token volume by verified model rates and shows the input and output costs for each workload.'],
  ['How accurate are the calculations?', 'The estimate depends on your usage averages and the published pricing tier shown for each model. Taxes, tools, cache discounts and negotiated rates can change your invoice. Annual figures assume twelve identical months.'],
  ['Is my data stored?', 'Your browser saves your workload draft locally and keeps the latest report in this tab’s session storage. The API processes requests in memory. Editing the draft invalidates the report. Clear this site’s browser data to erase both.'],
  ['Do I need an API key?', 'No. The calculator uses a locally maintained pricing catalog and makes no requests to model providers.'],
  ['Is TokenWise free?', 'Yes. The manual workload calculator is free to use and requires no account.'],
]

export function Providers() {
  return <section className="providers" aria-label="Supported providers"><div className="wrap providers-inner"><span className="eyebrow">Supported <br/>providers</span>
    <div className="provider-list">{[['OpenAI','openai'],['Anthropic','anthropic'],['Google Gemini','googlegemini'],['Mistral','mistralai'],['DeepSeek','deepseek'],['Groq','groq']].map(([name, id]) =>
      <div key={id} className={'provider ' + id}>{['openai','googlegemini'].includes(id) && <img src={'/providers/' + id + '.svg'} alt=""/>}
      {name === 'Google Gemini' ? <span aria-label={name}>Gemini</span> : name}</div>)}</div>
  </div></section>
}

export function HowItWorks() {
  return <section id="how-it-works" className="section wrap">
    <p className="eyebrow green">How it works</p><h2>From usage to insight.</h2>
    <div className="steps-grid">{steps.map(([Icon, title, copy], index) => <article className="step" key={title}>
      <div className="step-top"><span className="icon-tile"><Icon size={22}/></span><span className="step-number">STEP 0{index + 1}</span></div>
      <h3>{title}</h3><p>{copy}</p></article>)}</div>
  </section>
}

export function Methodology() {
  return <section id="methodology" className="method-section"><div className="section wrap">
    <p className="eyebrow green">Methodology</p><h2>Five ways to lower LLM costs.</h2>
    <p className="section-intro">Your baseline starts with monthly requests × average tokens × the published token rate. These techniques explain where future savings may come from.</p>
    <div className="methods-grid">{techniques.map(([Icon, title, copy]) => <article key={title}><Icon size={22}/><h3>{title}</h3><p>{copy}</p></article>)}</div>
  </div></section>
}

export function FAQ() {
  return <section id="faq" className="section wrap faq-layout"><div><p className="eyebrow green">FAQ</p><h2>Common questions.</h2>
    <a className="text-link" href="#methodology">Explore the methodology <ArrowRight size={15}/></a></div>
    <div>{faqs.map(([q, a]) => <details key={q}><summary>{q}<ChevronDown size={18}/></summary><p>{a}</p></details>)}</div>
  </section>
}
