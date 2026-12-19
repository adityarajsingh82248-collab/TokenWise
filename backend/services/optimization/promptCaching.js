import { z } from 'zod'
import { priceSegment, savings, segmentOptions, tokenCost } from './pricingSegment.js'

const optionsSchema = segmentOptions.extend({
  cacheHitPercent: z.number().min(0).max(100).default(50),
  ttlMinutes: z.int().positive().optional(),
  cacheMode: z.enum(['prefix', 'stored-object']).default('prefix'),
  pricingDate: z.iso.date().optional(),
  storedTokenHours: z.number().nonnegative().optional(),
}).refine(options => options.storedTokenHours === undefined || options.cacheMode === 'stored-object',
  { message: 'Stored token-hours require stored-object mode.' })

function validRate(rate) {
  return Number.isFinite(rate) && rate >= 0
}

function writePolicy(cache, standardRate, ttlMinutes) {
  if (cache.writeRates?.length) {
    const policy = ttlMinutes === undefined
      ? cache.writeRates.reduce((a, b) => a.ttlMinutes < b.ttlMinutes ? a : b)
      : cache.writeRates.find(item => item.ttlMinutes === ttlMinutes)
    if (validRate(policy?.pricePerMillion)) return policy
  } else if (ttlMinutes === undefined && validRate(cache.writeSurchargePerMillion)) {
    return { ttlMinutes: null, pricePerMillion: standardRate + cache.writeSurchargePerMillion }
  }
}

/** Estimate matching-prefix reuse at a configurable effective hit rate within retention. */
export function promptCaching(workload, options = {}, catalog) {
  const settings = optionsSchema.parse(options)
  const { selected, cost, rates } = priceSegment(workload, settings, catalog)
  const { averageInputTokens, monthlyRequests, repeatedPrefixPercent } = selected
  const cache = rates.caching
  const result = {
    modelId: selected.modelId, currency: 'USD', status: 'unavailable',
    originalInputCost: cost.inputCost, optimizedInputCost: cost.inputCost, outputCost: cost.outputCost,
    originalMonthlyCost: cost.monthlyCost, optimizedMonthlyCost: cost.monthlyCost,
    standardRequestCount: monthlyRequests, batchRequestCount: 0,
    uncachedInputTokens: monthlyRequests * averageInputTokens, standardInputCost: cost.inputCost,
    estimatedCacheReadTokens: 0, estimatedCacheWriteTokens: 0,
    outputTokens: monthlyRequests * selected.averageOutputTokens,
    cacheRelatedCharges: { read: 0, write: 0, storage: 0 },
    monthlySavings: 0, annualSavings: 0, assumptions: [...(cache?.conditions ?? [])], warnings: [],
  }
  function baseline(reason, status = 'unavailable') {
    return { ...result, status, warnings: [reason] }
  }
  if (settings.cacheMode === 'stored-object') {
    const storageRate = cache?.explicitStoragePerMillionTokenHours
    if (!validRate(storageRate)) return baseline('Explicit cache storage pricing is unverified.')
    return {
      ...baseline('Explicit cache creation billing is unverified. Storage alone cannot establish net savings.'),
      conditionalStorageCost: settings.storedTokenHours === undefined ? null : tokenCost(settings.storedTokenHours, storageRate),
    }
  }
  if (cache?.supported !== true || !validRate(cache.readPricePerMillion)) {
    return baseline('Cache support or read pricing is unverified for this context band.')
  }
  if (cache.writePricingChangesOn && settings.pricingDate >= cache.writePricingChangesOn) {
    return baseline('The catalogued write price has expired for the requested pricing date.')
  }
  if (!monthlyRequests || !averageInputTokens || !repeatedPrefixPercent) {
    return baseline('No repeated input tokens in the segment.', 'ineligible')
  }
  if (!Number.isSafeInteger(cache.minimumTokens) || cache.minimumTokens <= 0) {
    return baseline('Minimum cacheable prefix length is unverified.')
  }
  const block = cache.blockTokens ?? 1
  const available = Math.max(0, averageInputTokens - (cache.recomputedSuffixTokens ?? 0))
  const repeated = Math.min(available, averageInputTokens * repeatedPrefixPercent / 100)
  const prefix = Math.floor(repeated / block) * block
  if (prefix < cache.minimumTokens) return baseline('Reusable prefix falls below the model minimum.', 'ineligible')
  const policy = writePolicy(cache, rates.inputPricePerMillion, settings.ttlMinutes)
  if (!policy) return baseline('Write pricing or requested retention policy is unverified.')

  // The effective hit fraction includes expiry and eviction. Reserve at least one cold miss.
  const hits = Math.min(monthlyRequests - 1, monthlyRequests * settings.cacheHitPercent / 100)
  const estimatedCacheReadTokens = hits * prefix
  const estimatedCacheWriteTokens = (monthlyRequests - hits) * prefix
  const uncachedInputTokens = (averageInputTokens - prefix) * monthlyRequests
  const standardInputCost = tokenCost(uncachedInputTokens, rates.inputPricePerMillion)
  const read = tokenCost(estimatedCacheReadTokens, cache.readPricePerMillion)
  const write = tokenCost(estimatedCacheWriteTokens, policy.pricePerMillion)
  const optimizedInputCost = standardInputCost + read + write
  const monthlySavings = savings(cost.inputCost, optimizedInputCost)
  const assumptions = [...result.assumptions,
    `Effective hit assumption: ${settings.cacheHitPercent}% of requests, capped to reserve one cold miss. Every miss creates or recreates its prefix.`,
    policy.ttlMinutes ? `Write price includes ${policy.ttlMinutes} minutes of retention.`
      : 'Provider-managed implicit cache. Prefix misses pay standard input plus the catalogued write surcharge.',
  ]
  if (!monthlySavings) return {
    ...baseline('Cache reads do not offset creation and uncached input charges.', 'no-savings'),
    assumptions, candidateInputCost: optimizedInputCost,
  }
  return {
    ...result, status: 'conditional', optimizedInputCost, optimizedMonthlyCost: optimizedInputCost + cost.outputCost,
    standardInputCost, uncachedInputTokens, estimatedCacheReadTokens, estimatedCacheWriteTokens,
    cacheRelatedCharges: { read, write, storage: 0 }, monthlySavings, annualSavings: monthlySavings * 12,
    assumptions, warnings: ['Request timing, exact prefix matches and eviction determine realized hits. Validate against usage logs.'],
  }
}
