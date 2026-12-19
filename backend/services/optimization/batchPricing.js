import { z } from 'zod'
import { hasStandardRates } from '../../../shared/pricing.js'
import { priceSegment, savings, segmentOptions, tokenCost } from './pricingSegment.js'

const optionsSchema = segmentOptions.extend({
  endpointEligible: z.boolean().optional(),
  endpoint: z.string().min(1).optional(),
  completionWindowHours: z.int().positive().optional(),
})

function requestCharges(count, workload, rates) {
  const inputTokens = count * workload.averageInputTokens
  const outputTokens = count * workload.averageOutputTokens
  const inputCost = tokenCost(inputTokens, rates.inputPricePerMillion)
  const outputCost = tokenCost(outputTokens, rates.outputPricePerMillion)
  return { inputTokens, outputTokens, inputCost, outputCost, monthlyCost: inputCost + outputCost }
}

/** Price asynchronous inference alone. The percentage applies inside the selected segment. */
export function batchPricing(workload, options = {}, catalog) {
  const settings = optionsSchema.parse(options)
  const { selected, model, cost, rates } = priceSegment(workload, settings, catalog)
  const { monthlyRequests, batchCompatiblePercent } = selected
  const batch = rates.batch
  const result = {
    modelId: selected.modelId, currency: 'USD', status: 'unavailable',
    originalMonthlyCost: cost.monthlyCost, optimizedMonthlyCost: cost.monthlyCost,
    standardRequestCount: monthlyRequests, batchRequestCount: 0,
    standard: requestCharges(monthlyRequests, selected, rates),
    batch: requestCharges(0, selected, rates),
    monthlySavings: 0, annualSavings: 0,
    assumptions: [...(batch?.conditions ?? [])],
    warnings: ['Batch processing adds response latency. Confirm the endpoint and completion window suit the selected requests.'],
  }
  function baseline(reason, status = 'unavailable') {
    return { ...result, status, warnings: [...result.warnings, reason] }
  }
  if (batch?.supported !== true || !hasStandardRates(batch)) {
    return baseline('Batch eligibility or input and output rates are unverified for this context band.')
  }
  if (settings.endpointEligible === false) return baseline('The selected endpoint is ineligible for this batch API.')
  const submission = model.batchSubmission
  if (settings.endpoint !== undefined && !submission?.textEndpoints?.includes(settings.endpoint)) {
    return baseline('This text endpoint has no verified batch rule for the selected model.')
  }
  const window = settings.completionWindowHours
  if (window !== undefined && (!submission || window < submission.minWindowHours || window > submission.maxWindowHours)) {
    return baseline('The requested batch completion window is outside the verified submission policy.')
  }
  const batchRequestCount = batchCompatiblePercent === 100 ? monthlyRequests
    : Math.floor(monthlyRequests * batchCompatiblePercent / 100)
  if (!batchRequestCount) return baseline('No whole batch-compatible requests in this segment.', 'ineligible')

  const standardRequestCount = monthlyRequests - batchRequestCount
  const standard = requestCharges(standardRequestCount, selected, rates)
  const discounted = requestCharges(batchRequestCount, selected, batch)
  const optimizedMonthlyCost = standard.monthlyCost + discounted.monthlyCost
  const monthlySavings = savings(cost.monthlyCost, optimizedMonthlyCost)
  if (!monthlySavings) return {
    ...baseline('The batch estimate offers no cost reduction.', 'no-savings'),
    candidate: { batchRequestCount, standardRequestCount, standard, batch: discounted },
  }
  return {
    ...result, status: 'conditional', standardRequestCount, batchRequestCount, standard, batch: discounted,
    optimizedMonthlyCost, monthlySavings, annualSavings: monthlySavings * 12,
    assumptions: [...result.assumptions, 'Compatible requests meet provider restrictions and have the same average billable token counts as the segment.'],
  }
}
