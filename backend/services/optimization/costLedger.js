import { committedCapacity } from './committedCapacity.js'
import { savings } from './pricingSegment.js'

export const components = ['standardInput', 'standardOutput', 'batchInput', 'batchOutput', 'cacheRead', 'cacheWrite', 'cacheStorage']
export const sum = values => values.reduce((total, value) => total + value, 0)
export const unique = values => [...new Set(values)]
export const percent = (amount, base) => base > 0 ? amount / base * 100 : 0

/** Reconcile financial or token amounts without masking sub-cent discrepancies. */
export function reconcile(actual, expected, scale = expected) {
  const tolerance = 128 * Number.EPSILON * Math.max(Math.abs(scale), Math.abs(actual), Math.abs(expected))
  if (![actual, expected, scale].every(Number.isFinite) || Math.abs(actual - expected) > tolerance) {
    throw new RangeError('Optimization ledger failed to reconcile.')
  }
}

export function ledgerRow(workloadId, segment, channel, prices, cache, policy) {
  const { selected, rates, cost } = segment
  const batch = channel === 'batch'
  const inputTokens = selected.averageInputTokens * selected.monthlyRequests
  const outputTokens = selected.averageOutputTokens * selected.monthlyRequests
  const ordinaryTokens = cache?.uncachedInputTokens ?? inputTokens
  const ordinaryCost = cache?.standardInputCost ?? prices.inputCost
  const charges = {
    standardInput: batch ? 0 : ordinaryCost, standardOutput: batch ? 0 : prices.outputCost,
    batchInput: batch ? ordinaryCost : 0, batchOutput: batch ? prices.outputCost : 0,
    cacheRead: cache?.cacheRelatedCharges.read ?? 0, cacheWrite: cache?.cacheRelatedCharges.write ?? 0,
    cacheStorage: cache?.cacheRelatedCharges.storage ?? 0,
  }
  const tokens = {
    standardInput: batch ? 0 : ordinaryTokens, batchInput: batch ? ordinaryTokens : 0,
    cacheRead: cache?.estimatedCacheReadTokens ?? 0, cacheWrite: cache?.estimatedCacheWriteTokens ?? 0,
    output: outputTokens,
  }
  reconcile(ordinaryTokens + tokens.cacheRead + tokens.cacheWrite, inputTokens)
  const beforeMeterline = sum(Object.values(charges))
  const matches = (!policy.modelIds || policy.modelIds.includes(selected.modelId))
    && (!policy.workloadIds || policy.workloadIds.includes(workloadId))
  const pool = matches ? sum(components.filter(key => policy.components.includes(key)).map(key => charges[key])) : 0
  const capacity = committedCapacity({
    totalMonthlyCost: beforeMeterline, eligibleMonthlyCost: pool * policy.eligibleFraction,
    compatibility: policy.compatibility, discountRate: policy.discountRate,
  })
  const discounts = []
  const batchSavings = savings(cost.monthlyCost, prices.monthlyCost)
  if (batch && savings(beforeMeterline, cost.monthlyCost)) return null
  if (batch && !batchSavings && cache && savings(cost.monthlyCost, beforeMeterline)) {
    // Neither a neutral nor a cost-increasing batch step receives standalone credit here.
    discounts.push({ technique: 'batch-caching', amount: cost.monthlyCost - beforeMeterline })
  } else {
    if (batch) discounts.push({ technique: 'batch-processing', amount: batchSavings })
    if (cache) discounts.push({ technique: 'prompt-caching', amount: savings(prices.monthlyCost, beforeMeterline) })
  }
  discounts.push({ technique: 'committed-capacity', amount: capacity.monthlySavings })
  reconcile(sum(discounts.map(d => d.amount)), cost.monthlyCost - capacity.optimizedMonthlyCost, cost.monthlyCost)
  return {
    workloadId, modelId: selected.modelId, provider: selected.provider, channel, monthlyRequests: selected.monthlyRequests,
    averageInputTokens: selected.averageInputTokens, averageOutputTokens: selected.averageOutputTokens,
    tokens, charges, standardMonthlyCost: cost.monthlyCost, pricingBandAboveInputTokens: rates.aboveInputTokens ?? null,
    ratesPerMillion: {
      input: batch ? rates.batch.inputPricePerMillion : rates.inputPricePerMillion,
      output: batch ? rates.batch.outputPricePerMillion : rates.outputPricePerMillion,
      cacheRead: tokens.cacheRead ? charges.cacheRead / tokens.cacheRead * 1e6 : null,
      cacheWrite: tokens.cacheWrite ? charges.cacheWrite / tokens.cacheWrite * 1e6 : null,
    },
    eligibleCommittedCapacity: capacity.discountableCost, beforeMeterline, remainingExpenditure: capacity.optimizedMonthlyCost,
    discounts: discounts.filter(d => d.amount > 0), assumptions: [...(cache?.assumptions ?? []), ...capacity.assumptions],
    warnings: [...(cache?.warnings ?? []), ...capacity.warnings],
  }
}
