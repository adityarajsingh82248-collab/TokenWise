import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateCosts, PricingError } from '../services/costEngine.js'

const model = Object.freeze({ id: 'test', provider: 'Fixture', name: 'Fixture', inputPricePerMillion: 1.25, outputPricePerMillion: 5, pricingRules: [] })
const row = Object.freeze({ name: 'Chat', provider: 'Fixture', modelId: 'test', monthlyRequests: 1000, averageInputTokens: 400, averageOutputTokens: 100 })
const run = (rows, catalog = [model]) => calculateCosts(rows, catalog)

test('prices input, output and annual spend independently for multiple workloads', () => {
  const result = run([row, { ...row, monthlyRequests: 2000 }])
  assert.deepEqual(result.workloads.map(w => [w.inputCost, w.outputCost, w.monthlyCost, w.annualCost]), [[0.5, 0.5, 1, 12], [1, 1, 2, 24]])
  assert.deepEqual([result.workloadCount, result.inputCost, result.outputCost, result.monthlyCost, result.annualCost], [2, 1.5, 1.5, 3, 36])
})

test('retains sub-cent costs, including fractional average token counts', () => {
  assert.equal(run([{ ...row, monthlyRequests: 1, averageInputTokens: 0.5, averageOutputTokens: 0 }]).monthlyCost, 0.625 / 1e6)
})
test('zero requests and verified zero rates are valid', () => {
  assert.equal(run([{ ...row, monthlyRequests: 0 }]).annualCost, 0)
  assert.equal(run([row], [{ ...model, inputPricePerMillion: 0 }]).inputCost, 0)
})
test('rejects missing prices, mismatched providers and out-of-band input', () => {
  for (const change of [{ outputPricePerMillion: null }, { provider: 'Elsewhere' }, { contextWindow: { maxInputTokens: 399 } }]) {
    assert.throws(() => run([row], [{ ...model, ...change }]), PricingError)
  }
})

test('strictly above the input threshold reprices the entire input and output independently per workload', () => {
  const rule = { aboveInputTokens: 400, inputPricePerMillion: 2, outputPricePerMillion: 8 }
  const result = run([row, { ...row, averageInputTokens: 401 }], [{ ...model, pricingRules: [rule] }])
  assert.equal(result.workloads[0].monthlyCost, 1)
  assert.equal(result.workloads[1].inputCost, 0.802)
  assert.equal(result.workloads[1].outputCost, 0.8)
  assert.ok(Math.abs(result.monthlyCost - 2.602) < 1e-12)
})

test('missing band prices stop the estimate, including when output usage is zero', () => {
  const rule = { aboveInputTokens: 100, inputPricePerMillion: 0, outputPricePerMillion: null }
  assert.throws(() => run([{ ...row, averageOutputTokens: 0 }], [{ ...model, pricingRules: [rule] }]), PricingError)
})

test('verified output price with zero output tokens charges only input', () => {
  const result = run([{ ...row, averageOutputTokens: 0 }])
  assert.equal(result.outputCost, 0)
  assert.equal(result.monthlyCost, 0.5)
})
