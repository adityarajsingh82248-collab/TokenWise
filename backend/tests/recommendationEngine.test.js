import test from 'node:test'
import assert from 'node:assert/strict'
import { ZodError } from 'zod'
import { modelDowngrade } from '../services/optimization/modelDowngrade.js'
import { PricingError } from '../services/costEngine.js'
import { validateQualityDataset } from '../validators/quality.js'
import { request, model, assessment, profile, catalog, quality } from './fixtures/recommendations.js'

function run(overrides = {}, prices = catalog, profiles = quality) {
  return modelDowngrade([{ ...request, ...overrides }], prices, profiles)[0]
}

test('mid-tier candidate cuts monthly, annual and percentage expenditure using both token directions', () => {
  const r = run()
  assert.deepEqual([r.currentModel.monthlyCost, r.recommendedModel.id, r.recommendedModel.monthlyCost], [20, 'mid', 6])
  assert.deepEqual([r.monthlySavings, r.annualSavings, r.savingsPercentage], [14, 168, 70])
  assert.equal(r.recommendedModel.provider, 'Other host')
  assert.equal(r.evidence[0].modelVersion, 'mid')
  assert.ok(r.warnings.some(w => w.includes('actual workload')))
})
test('frontier-only rejects cheaper mid-tier and small candidates', () => {
  assert.deepEqual(run({qualityRequirement: 'Must stay frontier'}).alternatives.map(m => m.id), ['frontier'])
})
test('cheapest that works permits a task-qualified small model', () => {
  assert.equal(run({qualityRequirement: 'Cheapest that works'}).recommendedModel.id, 'small')
})
test('unknown, low confidence, empty evidence and incomplete citations cannot qualify', () => {
  const p = profile('mid', 'Mid-tier')
  for (const chat of [null, { ...p.taskQuality.Chat, confidence: 'low' }, { ...p.taskQuality.Chat, tier: null },
    { ...p.taskQuality.Chat, evidence: [] }, { ...p.taskQuality.Chat, evidence: [{}] }]) {
    const r = run({}, catalog, [{ ...p, taskQuality: { Chat: chat } }])
    assert.equal(r.recommendedModel.id, 'current')
    assert.deepEqual(r.alternatives, [])
  }
})
test('missing base or active band price excludes a candidate while a missing baseline fails', () => {
  for (const bad of [{ inputPricePerMillion: null }, { pricingRules: [{ aboveInputTokens: 999, inputPricePerMillion: 0, outputPricePerMillion: null }] }]) {
    assert.equal(run({}, [catalog[0], model('mid', 1, bad)]).monthlySavings, 0)
  }
  assert.throws(() => run({}, [model('current', 1, { outputPricePerMillion: null })]), PricingError)
})
test('screens exact combined, separate input/output, rounded and unknown windows', () => {
  for (const contextWindow of [{ combinedTokens: 1499 }, { maxInputTokens: 999, maxOutputTokens: 5000 },
    { maxInputTokens: 2000, maxOutputTokens: 499 }, { published: '1K' }, null]) {
    assert.equal(run({}, [catalog[0], model('mid', 1, { contextWindow })]).monthlySavings, 0)
  }
  assert.ok(run({}, [catalog[0], model('mid', 1, { contextWindow: { published: '2K' } })]).monthlySavings > 0)
  assert.equal(run({}, catalog, [{ ...quality[2], outputLimit: 499 }]).monthlySavings, 0)
})
test('ranks the three lowest positive-cost improvements with a stable ID tie break', () => {
  const ids = ['c', 'a', 'd', 'b']
  const candidates = ids.map(id => model(id, id === 'd' ? 2 : 1))
  const profiles = ids.map(id => profile(id, 'Mid-tier'))
  for (const order of [candidates, [...candidates].reverse()]) {
    assert.deepEqual(run({}, [catalog[0], ...order], profiles).alternatives.map(m => m.id), ['a', 'b', 'c'])
  }
})
test('already-efficient workload and equal-cost alternatives retain the original model', () => {
  const r = run({}, [catalog[0], model('mid', 10), model('frontier', 11)])
  assert.deepEqual(r.currentModel, r.recommendedModel)
  assert.deepEqual([r.monthlySavings, r.annualSavings, r.savingsPercentage], [0, 0, 0])
})
test('zero current spend gives finite zero percentages and a fallback', () => {
  for (const r of [run({monthlyRequests: 0}), run({}, [model('current', 0), catalog[2]])]) {
    assert.equal(r.savingsPercentage, 0)
    assert.deepEqual(r.alternatives, [])
  }
})
test('each workload uses its own current model, task and quality assessment', () => {
  const p = profile('small', 'Small')
  p.taskQuality['Code Generation'] = assessment('small', 'Frontier')
  const inputs = [request, { ...request, provider: 'Other host', modelId: 'mid', taskType: 'Code Generation', qualityRequirement: 'Must stay frontier' }]
  const r = modelDowngrade(inputs, catalog, [...quality.slice(0, 3), p])
  assert.deepEqual(r.map(w => w.recommendedModel.id), ['mid', 'small'])
  assert.deepEqual(r.map(w => w.monthlySavings), [14, 4])
})
test('agentic recommendations require evidence and confirmed tool-use capability', () => {
  const taskType = 'Agentic / Multi-step'
  const p = profile('mid', 'Mid-tier', taskType)
  for (const toolUse of [null, false, true]) {
    assert.equal(run({taskType}, catalog, [{ ...p, toolUse }]).recommendedModel.id, toolUse ? 'mid' : 'current')
  }
})
test('ranks active context prices, including an exactly zero alternative rate', () => {
  const mid = model('mid', 0, {pricingRules: [{ aboveInputTokens: 1000, inputPricePerMillion: 99, outputPricePerMillion: 99 }]})
  assert.equal(run({}, [catalog[0], mid]).savingsPercentage, 100)
  assert.equal(run({averageInputTokens: 1001}, [catalog[0], mid]).monthlySavings, 0)
})
test('rejects invalid workload enums through the existing schema', () => {
  for (const data of [{taskType: 'Other'}, {qualityRequirement: 'Anything'}]) assert.throws(() => run(data), ZodError)
})
test('quality profiles must cover every catalog ID and every workload task exactly once', () => {
  assert.equal(validateQualityDataset(quality, catalog).length, 4)
  assert.throws(() => validateQualityDataset(quality.slice(1), catalog), /Missing/)
  assert.throws(() => validateQualityDataset([...quality, quality[0]], catalog), /duplicate/)
  assert.throws(() => validateQualityDataset([{...quality[0], taskQuality:{}}], catalog), ZodError)
})
