import test from 'node:test'
import assert from 'node:assert/strict'
import { intelligentRouting } from '../services/optimization/intelligentRouting.js'
import { PricingError } from '../services/costEngine.js'
import { request, model, profile, catalog, quality } from './fixtures/recommendations.js'

function run(options = {}, workload = request, prices = catalog, profiles = quality) {
  return intelligentRouting([workload], options, prices, profiles)[0]
}

test('25% default splits standard input/output spend, preserves volume and annualizes the difference', () => {
  const r = run()
  assert.equal(r.eligible, true)
  assert.deepEqual(r.segments.map(s => [s.modelId, s.monthlyRequests, s.inputCost, s.outputCost]),
    [['mid', 250, 0.75, 0.75], ['current', 750, 7.5, 7.5]])
  assert.deepEqual([r.originalMonthlyCost, r.optimizedMonthlyCost, r.monthlySavings, r.annualSavings, r.savingsPercentage],
    [20, 16.5, 3.5, 42, 17.5])
  assert.equal(r.segments[0].averageInputTokens, 1000)
  assert.equal(r.segments[0].averageOutputTokens, 500)
  assert.equal(r.segments[0].pricing.inputPricePerMillion, 3)
})

test('scenarios apply only the requested allocation and conserve whole requests', () => {
  for (const routedPercent of [0, 25, 50, 75, 100]) {
    const r = run({ routedPercent, retainedPercent: 100 - routedPercent }, { ...request, monthlyRequests: 7 })
    const moved = Math.floor(7 * routedPercent / 100)
    assert.equal(r.segments.reduce((n, s) => n + s.monthlyRequests, 0), 7)
    assert.equal(r.segments.find(s => s.modelId === 'mid')?.monthlyRequests ?? 0, moved)
    assert.equal(r.eligible, moved > 0)
  }
})

test('both sides must meet the selected tier and evidence requirements', () => {
  const frontier = { ...request, qualityRequirement: 'Must stay frontier' }
  assert.equal(run({}, frontier).segments[0].modelId, 'frontier')
  assert.equal(run({ modelId: 'mid' }, frontier).eligible, false)
  assert.equal(run({}, { ...request, qualityRequirement: 'Cheapest that works' }).segments[0].modelId, 'small')
  for (const profiles of [quality.slice(1), [quality[0]], [quality[0], { ...quality[2], taskQuality: { Chat: null } }]]) {
    assert.equal(run({}, request, catalog, profiles).monthlySavings, 0)
  }
})

test('unpriced or incompatible candidates cannot take traffic and an unpriced baseline fails', () => {
  for (const change of [{ contextWindow: { combinedTokens: 1499 } }, { outputPricePerMillion: null },
    { pricingRules: [{ aboveInputTokens: 999, inputPricePerMillion: null, outputPricePerMillion: 1 }] }]) {
    assert.equal(run({}, request, [catalog[0], model('mid', 1, change)]).eligible, false)
  }
  assert.equal(run({}, request, [catalog[0], model('mid', 10)]).eligible, false)
  assert.throws(() => run({}, request, [model('current', 1, { inputPricePerMillion: null })]), PricingError)
})

test('agentic workloads require tool capability for both models', () => {
  const taskType = 'Agentic / Multi-step'
  const baseline = { ...profile('current', 'Frontier', taskType), toolUse: true }
  const cheaper = { ...profile('mid', 'Mid-tier', taskType), toolUse: true }
  for (const [first, second, eligible] of [[true, true, true], [true, null, false], [false, true, false]]) {
    assert.equal(run({}, { ...request, taskType }, catalog,
      [{ ...baseline, toolUse: first }, { ...cheaper, toolUse: second }]).eligible, eligible)
  }
})

test('replacement baseline and supplied volume determine the entire scenario', () => {
  const w = { ...request, qualityRequirement: 'Cheapest that works' }
  const r = run({ modelId: 'mid', segmentRequests: 100, routedPercent: 50 }, w)
  assert.deepEqual(r.segments.map(s => [s.modelId, s.monthlyRequests]), [['small', 50], ['mid', 50]])
  assert.equal(r.originalMonthlyCost, 0.6)
  assert.equal(r.optimizedMonthlyCost, 0.4)
  const exhausted = run({ modelId: 'small', segmentRequests: 100 }, w)
  assert.equal(exhausted.originalMonthlyCost, 0.2)
  assert.equal(exhausted.monthlySavings, 0)
})

test('segment pricing uses the active whole-request band', () => {
  const rates = { aboveInputTokens: 999, inputPricePerMillion: 2, outputPricePerMillion: 4 }
  const r = run({}, request, [catalog[0], model('mid', 1, { pricingRules: [rates] })])
  assert.equal(r.segments[0].pricing.aboveInputTokens, 999)
  assert.equal(r.segments[0].monthlyCost, 1)
})

test('zero requests and zero spend return finite baseline accounting', () => {
  for (const usage of [{ monthlyRequests: 0 }, { averageInputTokens: 0, averageOutputTokens: 0 }]) {
    const r = run({}, { ...request, ...usage })
    assert.deepEqual([r.originalMonthlyCost, r.optimizedMonthlyCost, r.annualSavings, r.savingsPercentage], [0, 0, 0, 0])
    assert.ok(Number.isFinite(r.segments[0].requestPercentage))
  }
})

test('rejects invalid percentages, inconsistent totals and oversized segments', () => {
  for (const options of [{ routedPercent: 101 }, { routedPercent: NaN }, { retainedPercent: -1 },
    { routedPercent: 25, retainedPercent: 50 }, { segmentRequests: 1001 }]) assert.throws(() => run(options))
})

test('multiple workloads preserve input order and deterministic candidate tie-breaking', () => {
  const prices = [catalog[0], model('a', 1), model('b', 1)]
  const profiles = [quality[0], profile('a', 'Mid-tier'), profile('b', 'Mid-tier')]
  const inputs = [request, { ...request, name: 'Other task', taskType: 'Summarization' }]
  const results = intelligentRouting(inputs, {}, prices, profiles)
  assert.equal(results[0].segments[0].modelId, 'a')
  assert.equal(results[1].workloadName, 'Other task')
  assert.equal(results[1].eligible, false)
  assert.deepEqual(results, intelligentRouting(inputs, {}, [...prices].reverse(), profiles))
})
