import { hasStandardRates, standardBand, tokenLimitIssue } from '../../../shared/pricing.js'

export const numericFields = ['monthlyRequests', 'averageInputTokens', 'averageOutputTokens', 'repeatedPrefixPercent', 'batchCompatiblePercent']
export const emptyWorkload = () => ({
  key: crypto.randomUUID(), name: '', provider: '', modelId: '',
  monthlyRequests: '', averageInputTokens: '', averageOutputTokens: '',
  taskType: 'Chat', qualityRequirement: 'Good enough is fine', repeatedPrefixPercent: '0', batchCompatiblePercent: '0',
})

export function toPayload(row) {
  const payload = { ...row, name: row.name.trim() }
  delete payload.key
  for (const field of numericFields) payload[field] = Number(row[field])
  return payload
}

export function workloadErrors(rows, catalog) {
  const errors = {}
  rows.forEach((row, index) => {
    const put = (field, message) => { errors[index + '.' + field] = message }
    if (!row.name.trim()) put('name', 'Enter a workload name.')
    if (!catalog.providers.includes(row.provider)) put('provider', 'Choose your current provider.')
    const model = catalog.models.find(item => item.provider === row.provider && item.id === row.modelId)
    if (!hasStandardRates(model)) put('modelId', 'Choose a model with verified pricing.')
    if (!catalog.taskTypes.includes(row.taskType)) put('taskType', 'Choose a task type.')
    if (!catalog.qualityRequirements.includes(row.qualityRequirement)) put('qualityRequirement', 'Choose a quality requirement.')
    for (const field of numericFields) {
      const value = Number(row[field])
      if (row[field].trim() === '' || !Number.isFinite(value)) put(field, 'Enter a number.')
      else if (value < 0) put(field, 'Enter zero or more.')
      else if (field.endsWith('Percent') && value > 100) put(field, 'Use a percentage from 0 to 100.')
      else if (field === 'monthlyRequests' && !Number.isSafeInteger(value)) put(field, 'Enter a whole number within the supported range.')
      else if (value > Number.MAX_SAFE_INTEGER) put(field, 'This number is too large.')
    }
    if (hasStandardRates(model) && !errors[index + '.averageInputTokens'] && !errors[index + '.averageOutputTokens']) {
      const input = Number(row.averageInputTokens)
      const issue = tokenLimitIssue(model, input, Number(row.averageOutputTokens))
      if (issue) put(...issue)
      else if (!hasStandardRates(standardBand(model, input))) put('averageInputTokens', 'Standard pricing is unavailable for this input length.')
    }
  })
  return errors
}

export function optimizationErrors(rows, catalog) {
  const errors = workloadErrors(rows, catalog)
  const limits = catalog.optimizationLimits
  if (!limits) return { ...errors, workloads: 'Optimization is unavailable on this API. Check the configured backend and refresh.' }
  if (rows.length > limits.workloads) errors.workloads = 'Optimize up to ' + limits.workloads + ' workloads at once.'
  rows.forEach((row, i) => {
    for (const field of ['monthlyRequests', 'averageInputTokens', 'averageOutputTokens']) {
      const max = field === 'monthlyRequests' ? limits.monthlyRequests : limits.averageTokens
      if (Number(row[field]) > max) errors[i + '.' + field] = 'Enter ' + count(max) + ' or fewer.'
    }
  })
  return errors
}

export const count = value => new Intl.NumberFormat('en-US', { maximumSignificantDigits: 15 }).format(value)
export const percentage = value => value > 0 && value < 0.01 ? '< 0.01%' : count(Number(value.toFixed(2))) + '%'

export function dollars(value) {
  if (value > 0 && value < 0.000001) return '< $0.000001'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value > 0 && value < 0.01 ? 6 : 2 }).format(value)
}
