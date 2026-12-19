import test from 'node:test'
import assert from 'node:assert/strict'
import { batchPricing } from '../services/optimization/batchPricing.js'
import { model, workload } from './fixtures/optimization.js'

function estimate(usage = {}, batch = {}, options = {}) {
  return batchPricing({ ...workload, ...usage }, options, [{ ...model, batch: { ...model.batch, ...batch } }])
}

test('partial batch uses distinct input and output discounts and partitions all tokens', () => {
  const r = estimate()
  assert.equal(r.status, 'conditional')
  assert.equal(r.originalMonthlyCost, 2000)
  assert.equal(r.standardRequestCount, 70_000)
  assert.equal(r.batchRequestCount, 30_000)
  assert.deepEqual(r.standard, {
    inputTokens: 140_000_000, outputTokens: 70_000_000, inputCost: 700, outputCost: 700, monthlyCost: 1400,
  })
  assert.deepEqual(r.batch, {
    inputTokens: 60_000_000, outputTokens: 30_000_000, inputCost: 120, outputCost: 210, monthlyCost: 330,
  })
  assert.equal(r.optimizedMonthlyCost, 1730)
  assert.equal(r.monthlySavings, 270)
  assert.equal(r.annualSavings, 3240)
  assert.ok(r.warnings.some(note => note.includes('latency')))
})

test('full batch uses only batch rates even when a verified stacked rate exists', () => {
  const r = estimate({ batchCompatiblePercent: 100, repeatedPrefixPercent: 100 }, {
    combinesWithCaching: true, cachedInputPricePerMillion: 0,
  })
  assert.equal(r.batchRequestCount, workload.monthlyRequests)
  assert.equal(r.standard.monthlyCost, 0)
  assert.equal(r.optimizedMonthlyCost, 1100)
})

test('zero batch percentage, zero requests and fractional request allocation', () => {
  for (const usage of [{ batchCompatiblePercent: 0 }, { monthlyRequests: 0 }]) {
    const r = estimate(usage)
    assert.equal(r.status, 'ineligible')
    assert.equal(r.optimizedMonthlyCost, r.originalMonthlyCost)
    assert.equal(r.monthlySavings, 0)
  }
  const r = estimate({ monthlyRequests: 11 })
  assert.equal(r.batchRequestCount, 3)
  assert.equal(r.standardRequestCount, 8)
})

test('unverified support, missing rates and incompatible endpoints are unavailable', () => {
  for (const r of [estimate({}, { supported: false }), estimate({}, { supported: null }),
    estimate({}, { inputPricePerMillion: null }), estimate({}, { outputPricePerMillion: null }),
    estimate({}, {}, { endpointEligible: false })]) {
    assert.equal(r.status, 'unavailable')
    assert.equal(r.annualSavings, 0)
    assert.equal(r.standardRequestCount, workload.monthlyRequests)
    assert.equal(r.batch.monthlyCost, 0)
    assert.ok(r.warnings.length)
  }
})

test('equal or more expensive batch pricing retains all requests at standard rates', () => {
  for (const rate of [5, 6]) {
    const r = estimate({}, { inputPricePerMillion: rate, outputPricePerMillion: 10 })
    assert.equal(r.status, 'no-savings')
    assert.equal(r.monthlySavings, 0)
    assert.equal(r.batchRequestCount, 0)
    assert.equal(r.optimizedMonthlyCost, r.originalMonthlyCost)
  }
})

test('explicit endpoint and completion window must fit the selected model submission rules', () => {
  const catalog = [{ ...model, batchSubmission: { minWindowHours: 12, maxWindowHours: 48, textEndpoints: ['/text'] } }]
  for (const hours of [12, 24, 48]) {
    assert.equal(batchPricing(workload, { endpoint: '/text', completionWindowHours: hours }, catalog).status, 'conditional')
  }
  for (const options of [{ endpoint: '/audio' }, { completionWindowHours: 11 }, { completionWindowHours: 49 }]) {
    assert.equal(batchPricing(workload, options, catalog).status, 'unavailable')
  }
  assert.equal(estimate({}, {}, { endpoint: '/unknown' }).status, 'unavailable')
})

test('handles zero expenditure, zero output tokens and verified zero batch rates', () => {
  const zero = estimate({ averageInputTokens: 0, averageOutputTokens: 0 })
  assert.equal(zero.monthlySavings, 0)
  assert.equal(zero.optimizedMonthlyCost, 0)
  const r = estimate({ averageOutputTokens: 0 }, { inputPricePerMillion: 0 })
  assert.equal(r.monthlySavings, 300)
  assert.equal(r.batch.inputCost, 0)
})

test('replacement catalog rates, request segment and exclusive context threshold', () => {
  const replacement = {
    ...model, id: 'replacement', provider: 'Other', inputPricePerMillion: 4, pricingRules: [{
      aboveInputTokens: 2000, inputPricePerMillion: 8, outputPricePerMillion: 15,
      batch: { ...model.batch, inputPricePerMillion: 1, outputPricePerMillion: 6 },
    }],
  }
  const options = { modelId: replacement.id, segmentRequests: 1000 }
  const lower = batchPricing(workload, options, [model, replacement])
  assert.equal(lower.originalMonthlyCost, 18)
  assert.equal(lower.batch.inputCost, 1.2)
  const upper = batchPricing({ ...workload, averageInputTokens: 3000 }, options, [model, replacement])
  assert.equal(upper.originalMonthlyCost, 39)
  assert.equal(upper.batch.inputCost, 0.9)
  assert.equal(upper.batch.outputCost, 1.8)
  assert.equal(upper.standardRequestCount, 700)
  assert.equal(upper.modelId, replacement.id)
})

test('invalid percentage, missing baseline and overlarge segments fail validation', () => {
  for (const value of [-1, 101, NaN, Infinity]) assert.throws(() => estimate({ batchCompatiblePercent: value }))
  assert.throws(() => estimate({}, {}, { segmentRequests: 100_001 }))
  assert.throws(() => batchPricing(workload, {}, [{ ...model, inputPricePerMillion: null }]), /verified pricing/)
  assert.throws(() => batchPricing(workload, {}, [{ ...model, contextWindow: { maxInputTokens: 1000 } }]), /input tokens/)
})

test('equivalent fractional prices do not produce floating-point savings', () => {
  const rates = { inputPricePerMillion: 0.03, outputPricePerMillion: 0.17 }
  const r = batchPricing({ ...workload, monthlyRequests: 19, averageInputTokens: 14.7 }, {},
    [{ ...model, ...rates, batch: { ...model.batch, ...rates } }])
  assert.equal(r.monthlySavings, 0)
  assert.equal(r.optimizedMonthlyCost, r.originalMonthlyCost)
})
