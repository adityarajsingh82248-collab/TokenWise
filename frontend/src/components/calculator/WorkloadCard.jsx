import { ExternalLink, Layers, Trash2 } from 'lucide-react'
import { Field } from './Field'
import { hasStandardRates, standardBand } from '../../../../shared/pricing.js'

export default function WorkloadCard({ row, index, catalog, onChange, remove, errors }) {
  const fields = { row, index, onChange, errors }
  const models = catalog.models.filter(model => model.provider === row.provider)
  const selected = models.find(model => model.id === row.modelId)
  const rates = selected && standardBand(selected, Number(row.averageInputTokens))
  return <section className="work-card" aria-label={'Workload ' + (index + 1)}>
    <div className="work-head"><div><Layers size={17}/><h2>Workload {String(index + 1).padStart(2, '0')}</h2></div>
      <button type="button" className="remove" aria-label={'Remove workload ' + (index + 1)} onClick={remove}><Trash2 size={16}/> Remove</button></div>
    <div className="work-fields">
      <Field {...fields} field="name" label="Workload name" placeholder="e.g. Customer support assistant" wide/>
      <Field {...fields} field="provider" label="Current AI provider" placeholder="Select provider" options={catalog.providers}/>
      <Field {...fields} field="modelId" label="Current AI model" placeholder={row.provider ? 'Select model' : 'Choose a provider first'} disabled={!row.provider}
        options={models.map(model => ({ id: model.id, label: model.name, disabled: !hasStandardRates(model) }))}/>
      {selected && <div className="price-note field-wide">{hasStandardRates(selected) && hasStandardRates(rates)
        ? <div><strong>USD per 1M tokens</strong> · Input ${rates.inputPricePerMillion} · Output ${rates.outputPricePerMillion}</div>
        : <p>Verified standard pricing is unavailable.</p>}
        <a href={selected.sources[0]} target="_blank" rel="noreferrer">{selected.lastVerified ? 'Verified ' + selected.lastVerified : 'Pricing source'}<ExternalLink size={12}/></a>
        {selected.pricingRules.map(rule => <p key={rule.aboveInputTokens}>Rates change above {rule.aboveInputTokens.toLocaleString('en-US')} input tokens per request. Enter requests on opposite sides of this threshold as separate workloads.</p>)}
        {selected.rateNote && <p>{selected.rateNote}</p>}</div>}
      <Field {...fields} field="monthlyRequests" label="Monthly requests" type="number" step="1" placeholder="e.g. 10000" wide/>
      <Field {...fields} field="averageInputTokens" label="Average input tokens per request" type="number" step="any" placeholder="e.g. 800" hint="Tokens are pieces of text processed by the model. Include instructions and context sent with each request."/>
      <Field {...fields} field="averageOutputTokens" label="Average output tokens per request" type="number" step="any" placeholder="e.g. 250" hint="Use the average number of billable tokens generated per request, including billable reasoning tokens."/>
      <Field {...fields} field="taskType" label="Task type" options={catalog.taskTypes}/>
      <Field {...fields} field="qualityRequirement" label="Quality requirement" options={catalog.qualityRequirements}/>
      <Field {...fields} field="repeatedPrefixPercent" label="Repeated input prefix (%)" type="number" max="100" step="any" hint="The percentage of input tokens shared at the beginning of prompts. Cache hits also depend on timing and the model’s retention policy."/>
      <Field {...fields} field="batchCompatiblePercent" label="Batch-compatible requests (%)" type="number" max="100" step="any" hint="The share of requests that can wait for asynchronous processing. Current costs use standard pricing."/>
    </div>
  </section>
}
