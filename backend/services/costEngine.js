import { hasStandardRates, standardBand, tokenLimitIssue } from '../../shared/pricing.js'

/** A catalog lookup failure associated with a particular workload field. */
export class PricingError extends Error {
  constructor(index, field, message) {
    super(message)
    this.path = [index, field]
  }
}

/**
 * Price validated workloads using the supplied catalog without mutation or rounding.
 * @param {Array<object>} workloads Validated monthly workload descriptions.
 * @param {Array<object>} catalog Server-owned rates in USD per million tokens.
 */
export function calculateCosts(workloads, catalog) {
  const breakdown = workloads.map((workload, index) => {
    const model = catalog.find(item => item.provider === workload.provider && item.id === workload.modelId)
    if (!hasStandardRates(model)) {
      throw new PricingError(index, 'modelId', 'Select a model with verified pricing from this provider.')
    }
    const issue = tokenLimitIssue(model, workload.averageInputTokens, workload.averageOutputTokens)
    if (issue) throw new PricingError(index, ...issue)
    const rates = standardBand(model, workload.averageInputTokens)
    if (!hasStandardRates(rates)) {
      throw new PricingError(index, 'averageInputTokens', 'Standard pricing is unavailable for this input length.')
    }
    const inputCost = workload.monthlyRequests * workload.averageInputTokens * rates.inputPricePerMillion / 1_000_000
    const outputCost = workload.monthlyRequests * workload.averageOutputTokens * rates.outputPricePerMillion / 1_000_000
    const monthlyCost = inputCost + outputCost
    return {
      name: workload.name, provider: model.provider, modelId: model.id, modelName: model.name,
      inputCost, outputCost, monthlyCost, annualCost: monthlyCost * 12,
      inputPricePerMillion: rates.inputPricePerMillion, outputPricePerMillion: rates.outputPricePerMillion,
      rateNote: model.pricingRules.length
        ? `Applied USD per 1M tokens at this input length: $${rates.inputPricePerMillion} input, $${rates.outputPricePerMillion} output.`
        : model.rateNote,
    }
  })
  const inputCost = breakdown.reduce((sum, row) => sum + row.inputCost, 0)
  const outputCost = breakdown.reduce((sum, row) => sum + row.outputCost, 0)
  const monthlyCost = inputCost + outputCost
  return { currency: 'USD', workloadCount: breakdown.length, inputCost, outputCost, monthlyCost, annualCost: monthlyCost * 12, workloads: breakdown }
}
