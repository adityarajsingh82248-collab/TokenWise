import test from 'node:test'
import assert from 'node:assert/strict'
import { promptCaching } from '../services/optimization/promptCaching.js'
import { model, workload } from './fixtures/optimization.js'

function estimate(options = {}, usage = {}, caching = {}) {
  return promptCaching({ ...workload, ...usage }, options, [{ ...model, caching: { ...model.caching, ...caching } }])
}

test('partial hits, cold writes and unchanged output reconcile to segment totals', () => {
  const r = estimate({ cacheHitPercent: 75 })
  assert.equal(r.status, 'conditional')
  assert.equal(r.originalInputCost, 1000)
  assert.equal(r.uncachedInputTokens, 120_000_000)
  assert.equal(r.estimatedCacheReadTokens, 60_000_000)
  assert.equal(r.estimatedCacheWriteTokens, 20_000_000)
  assert.deepEqual(r.cacheRelatedCharges, { read: 30, write: 120, storage: 0 })
  assert.equal(r.standardInputCost, 600)
  assert.equal(r.optimizedInputCost, 750)
  assert.equal(r.outputCost, 1000)
  assert.equal(r.outputTokens, 100_000_000)
  assert.equal(r.optimizedMonthlyCost, 1750)
  assert.equal(r.monthlySavings, 250)
  assert.equal(r.annualSavings, 3000)
  assert.equal(r.batchRequestCount, 0)
})

test('defaults to 50% hits, selects shortest TTL and honors a selected longer TTL', () => {
  assert.equal(estimate().cacheRelatedCharges.write, 240)
  assert.equal(estimate({ ttlMinutes: 60 }).cacheRelatedCharges.write, 360)
  assert.equal(estimate({ ttlMinutes: 30 }).status, 'unavailable')
})

test('implicit misses incur standard input plus verified surcharge', () => {
  const r = estimate({}, {}, { writeRates: [], writeSurchargePerMillion: 0.25 })
  assert.equal(r.cacheRelatedCharges.write, 210)
  assert.equal(r.optimizedInputCost, 830)
  assert.equal(estimate({ ttlMinutes: 5 }, {}, { writeRates: [], writeSurchargePerMillion: 0 }).status, 'unavailable')
})

test('unsupported, unpriced or unknown-floor cache returns the full standard plan', () => {
  for (const rule of [{ supported: false }, { supported: null }, { readPricePerMillion: null },
    { minimumTokens: null }, { writeRates: [], writeSurchargePerMillion: null }]) {
    const r = estimate({}, {}, rule)
    assert.equal(r.status, 'unavailable')
    assert.equal(r.monthlySavings, 0)
    assert.equal(r.optimizedMonthlyCost, r.originalMonthlyCost)
    assert.equal(r.estimatedCacheWriteTokens, 0)
    assert.ok(r.warnings.length)
  }
})

test('minimum length applies after suffix exclusion and block alignment', () => {
  const rule = { minimumTokens: 512, blockTokens: 64, recomputedSuffixTokens: 700 }
  const usage = { averageInputTokens: 1211, repeatedPrefixPercent: 100 }
  assert.equal(estimate({}, usage, rule).status, 'ineligible')
  const r = estimate({}, { ...usage, averageInputTokens: 1275 }, rule)
  assert.equal(r.estimatedCacheReadTokens + r.estimatedCacheWriteTokens, 512 * workload.monthlyRequests)
})

test('zero requests, input or prefix retain the baseline', () => {
  for (const usage of [{ monthlyRequests: 0 }, { averageInputTokens: 0 }, { repeatedPrefixPercent: 0 }]) {
    const r = estimate({}, usage)
    assert.equal(r.status, 'ineligible')
    assert.equal(r.annualSavings, 0)
    assert.equal(r.optimizedMonthlyCost, r.originalMonthlyCost)
  }
})

test('full prefix and 100% requested hits still pay for one cold creation', () => {
  const r = estimate({ cacheHitPercent: 100 }, { repeatedPrefixPercent: 100, averageOutputTokens: 0 })
  assert.equal(r.uncachedInputTokens, 0)
  assert.equal(r.estimatedCacheWriteTokens, 2000)
  assert.equal(r.estimatedCacheReadTokens, 199_998_000)
  assert.equal(r.outputCost, 0)
})

test('uneconomic cache or a single cold request retains standard accounting', () => {
  for (const r of [estimate({ cacheHitPercent: 0 }), estimate({ segmentRequests: 1, cacheHitPercent: 100 })]) {
    assert.equal(r.status, 'no-savings')
    assert.ok(r.candidateInputCost > r.originalInputCost)
    assert.equal(r.optimizedInputCost, r.originalInputCost)
    assert.equal(r.monthlySavings, 0)
    assert.deepEqual(r.cacheRelatedCharges, { read: 0, write: 0, storage: 0 })
  }
})

test('replacement model and its active band price the selected segment', () => {
  const replacement = {
    ...model, id: 'replacement', provider: 'Other', pricingRules: [{
      aboveInputTokens: 1999, inputPricePerMillion: 8, outputPricePerMillion: 3,
      caching: { ...model.caching, readPricePerMillion: 0, writeRates: [], writeSurchargePerMillion: 0 },
    }],
  }
  const options = { modelId: replacement.id, segmentRequests: 1000 }
  const r = promptCaching(workload, options, [model, replacement])
  assert.equal(r.modelId, 'replacement')
  assert.equal(r.originalInputCost, 16)
  assert.equal(r.outputCost, 3)
  assert.equal(r.estimatedCacheReadTokens, 400_000)
  assert.equal(r.cacheRelatedCharges.write, 3.2)
  assert.equal(r.standardRequestCount, 1000)
  assert.equal(r.optimizedMonthlyCost, 15.8)
})

test('stored objects distinguish known token-hour fees from unknown creation costs', () => {
  const r = estimate({ cacheMode: 'stored-object', storedTokenHours: 2_000_000 }, {}, { explicitStoragePerMillionTokenHours: 1.5 })
  assert.equal(r.conditionalStorageCost, 3)
  assert.equal(r.status, 'unavailable')
  assert.equal(r.monthlySavings, 0)
  assert.equal(estimate({ cacheMode: 'stored-object' }).status, 'unavailable')
})

test('rejects invalid percentages, nonfinite inputs and oversized segments', () => {
  for (const value of [-1, 101, NaN, Infinity]) {
    assert.throws(() => estimate({ cacheHitPercent: value }))
    assert.throws(() => estimate({}, { repeatedPrefixPercent: value }))
  }
  assert.throws(() => estimate({ segmentRequests: workload.monthlyRequests + 1 }))
})

test('a scheduled price change disables the snapshot rate on the effective date', () => {
  const policy = { writePricingChangesOn: '2026-01-10' }
  assert.equal(estimate({ pricingDate: '2026-01-09' }, {}, policy).status, 'conditional')
  assert.equal(estimate({ pricingDate: '2026-01-10' }, {}, policy).status, 'unavailable')
})
