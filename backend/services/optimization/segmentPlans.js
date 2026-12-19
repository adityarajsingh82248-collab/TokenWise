import { priceSegment, savings } from './pricingSegment.js'
import { promptCaching } from './promptCaching.js'
import { batchPricing } from './batchPricing.js'
import { ledgerRow, sum } from './costLedger.js'

/** Present an explicitly verified joint tariff to the existing cache estimator. */
function combinedModel({ model, rates }) {
  const batch = rates.batch
  if (batch?.combinesWithCaching !== true || !Number.isFinite(batch.cachedInputPricePerMillion)) return null
  if (!batch.cacheWriteRates?.length && !Number.isFinite(batch.cacheWriteSurchargePerMillion)) return null
  return {
    ...model, pricingRules: [], inputPricePerMillion: batch.inputPricePerMillion,
    outputPricePerMillion: batch.outputPricePerMillion, caching: {
      ...rates.caching, readPricePerMillion: batch.cachedInputPricePerMillion,
      writeRates: batch.cacheWriteRates ?? [], writeSurchargePerMillion: batch.cacheWriteSurchargePerMillion ?? null,
    },
  }
}

export function choosePlan(plans) {
  return plans.reduce((best, next) => savings(best.final, next.final) > 0 ? next : best)
}

/** Evaluate complete plans on one model allocation. Each plan partitions the same requests. */
export function optimizeSegment(workloadId, workload, allocation, settings, catalog) {
  const segment = priceSegment(workload, { modelId: allocation.modelId, segmentRequests: allocation.monthlyRequests }, catalog)
  const usage = segment.selected
  const observations = []
  const plans = []
  function consider(id, rows) {
    if (rows.includes(null)) return
    const final = sum(rows.map(row => row.remainingExpenditure))
    plans.push({ id, rows, final })
  }
  function cacheOptions(part, channel, prices, cacheCatalog) {
    const row = cache => ledgerRow(workloadId, part, channel, prices, cache, settings.capacity)
    const choices = [row(null)]
    if (!cacheCatalog) {
      observations.push({ technique: 'batch-caching', status: 'unsupported', reason: 'Combined read and write billing is unverified or incompatible.' })
      return choices
    }
    const cache = promptCaching(part.selected, settings.cache, cacheCatalog)
    observations.push({ technique: 'prompt-caching', channel, status: cache.status, reason: cache.warnings.join(' ') })
    if (cache.status === 'conditional') choices.push(row(cache))
    return choices
  }

  const [standard, cached] = cacheOptions(segment, 'standard', segment.cost, catalog)
  consider('standard', [standard])
  if (cached) consider('cache', [cached])

  const batch = batchPricing(usage, settings.batch, catalog)
  observations.push({ technique: 'batch-processing', status: batch.status, reason: batch.warnings.join(' ') })
  const split = batch.candidate ?? batch
  if (split.batchRequestCount) {
    const part = count => priceSegment(usage, { segmentRequests: count }, catalog)
    const standardChoices = split.standardRequestCount
      ? cacheOptions(part(split.standardRequestCount), 'standard', split.standard, catalog).map(row => [row])
      : [[]]
    const joint = combinedModel(segment)
    const batchChoices = cacheOptions(part(split.batchRequestCount), 'batch', split.batch, joint ? [joint] : null)
    for (const normal of standardChoices) {
      for (const batched of batchChoices) {
        if (!batched) continue
        batched.warnings = [...new Set([...batched.warnings, ...batch.warnings])]
        batched.assumptions = [...new Set([...batched.assumptions, ...batch.assumptions])]
        const id = ['batch', ...(normal[0]?.tokens.cacheRead ? ['standard-cache'] : []),
          ...(batched.tokens.cacheRead ? ['batch-cache'] : [])].join('+')
        consider(id, [...normal, batched])
      }
    }
  }
  const best = choosePlan(plans)
  const eligibleCost = sum(best.rows.map(row => row.eligibleCommittedCapacity))
  observations.push({
    technique: 'committed-capacity',
    status: settings.capacity.compatibility !== 'compatible' ? 'unsupported'
      : best.rows.some(row => row.discounts.some(d => d.technique === 'committed-capacity')) ? 'applied' : 'no-savings',
    reason: `Hypothetical capacity compatibility: ${settings.capacity.compatibility}. Eligible remaining USD: ${eligibleCost}.`,
  })
  return { ...best, modelId: usage.modelId, observations, alternatives: plans.map(p => ({
    plan: p.id, final: p.final, status: p === best ? 'selected' : 'available-unselected',
  })) }
}
