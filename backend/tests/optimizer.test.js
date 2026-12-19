import test from 'node:test'
import assert from 'node:assert/strict'
import { optimizeWorkloads } from '../services/optimization/optimizer.js'
import { request, model, profile } from './fixtures/recommendations.js'
import { components } from '../services/optimization/costLedger.js'

const usage = { ...request, repeatedPrefixPercent: 100 }
const base = model('current', 500)
const lower = model('replacement', 300)
const cache = { supported: true, minimumTokens: 10, readPricePerMillion: 200, writeRates: [], writeSurchargePerMillion: 0, conditions: [] }
const batch = { supported: true, inputPricePerMillion: 240, outputPricePerMillion: 600, combinesWithCaching: false, conditions: [] }
const stacked = { ...batch, combinesWithCaching: true, cachedInputPricePerMillion: 60, cacheWriteSurchargePerMillion: 0 }
const capacity = { components, compatibility: 'compatible' }
const close = (a, b) => assert.ok(Math.abs(a-b) <= 1e-10 * Math.max(1, Math.abs(b)), `${a} != ${b}`)
function report(prices = [base], options = {}, inputs = [usage], quality = prices.map(m => profile(m.id, 'Frontier'))) {
  return optimizeWorkloads(inputs, options, prices, quality)
}
function ids(r) { return r.optimizationBreakdown.map(s => s.technique) }

test('baseline fallback retains both original cost components without disclosing workload names', () => {
  const r = report()
  assert.equal(r.summary.currentMonthlyCost, 1000)
  assert.deepEqual([r.workloads[0].originalInputCost, r.workloads[0].originalOutputCost], [500, 500])
  assert.equal(r.summary.monthlySavings, 0)
  assert.deepEqual(r.topRecommendations, [])
  assert.equal(JSON.stringify(r).includes(usage.name), false)
})
test('downgrade only uses the cheapest eligible model', () => {
  const r = report([base, lower])
  assert.deepEqual(ids(r), ['model-downgrade'])
  assert.equal(r.summary.optimizedMonthlyCost, 600)
  assert.equal(r.alternativeModels[0].models[0].id, lower.id)
})
test('routing only when full migration is excluded preserves both request segments', () => {
  const r = report([base, lower], { allowFullReplacement: false })
  assert.deepEqual(ids(r), ['intelligent-routing'])
  assert.equal(r.summary.optimizedMonthlyCost, 900)
  assert.deepEqual(r.workloads[0].ledger.map(s => s.monthlyRequests), [250, 750])
})
test('caching only preserves output and charges prefix misses', () => {
  const r = report([{ ...base, caching: cache }])
  assert.deepEqual(ids(r), ['prompt-caching'])
  assert.deepEqual([r.summary.optimizedMonthlyCost, r.workloads[0].ledger[0].charges.cacheWrite], [850, 250])
})
test('batch only charges configured input and output independently', () => {
  const r = report([{ ...base, batch }])
  assert.deepEqual(ids(r), ['batch-processing'])
  assert.equal(r.summary.optimizedMonthlyCost, 540)
})
test('hypothetical capacity alone requires positive eligible compatible spend', () => {
  const r = report([base], { capacity })
  assert.deepEqual(ids(r), ['committed-capacity'])
  assert.equal(r.summary.providerOptimizationSavings, 0)
  assert.equal(r.summary.hypotheticalMeterlineSavings, 200)
  for (const compatibility of ['unknown','incompatible']) {
    assert.equal(report([base], { capacity: { ...capacity, compatibility } }).summary.monthlySavings, 0)
  }
})
test('replacement caching uses the replacement write and read tariff', () => {
  const r = report([base, { ...lower, caching: cache }])
  assert.deepEqual(ids(r), ['model-downgrade', 'prompt-caching'])
  assert.equal(r.summary.optimizedMonthlyCost, 550)
})
test('replacement batching uses the replacement tariff', () => {
  const r = report([base, { ...lower, batch }])
  assert.deepEqual(ids(r), ['model-downgrade', 'batch-processing'])
  assert.equal(r.summary.optimizedMonthlyCost, 540)
})
test('full replacement and routing are mutually exclusive, including in recommendations', () => {
  const r = report([base, lower])
  assert.deepEqual(ids(r), ['model-downgrade'])
  const route = r.alternativeStrategies[0].strategies.find(s => s.strategy === 'intelligent-routing')
  assert.equal(route.status, 'available-unselected')
  assert.equal(route.optimizedMonthlyCost, 900)
  assert.equal(r.topRecommendations.find(s => s.technique === 'intelligent-routing').includedInSelectedPlan, false)
})
test('verified combined tariffs partition batch input into reads and paid writes', () => {
  const r = report([{ ...base, caching: cache, batch: stacked }])
  assert.equal(r.summary.optimizedMonthlyCost, 450)
  const row = r.workloads[0].ledger[0]
  assert.deepEqual(row.tokens, { standardInput: 0, batchInput: 0, cacheRead: 500000, cacheWrite: 500000, output: 500000 })
  assert.deepEqual(row.charges, { standardInput: 0, standardOutput: 0, batchInput: 0, batchOutput: 300, cacheRead: 30, cacheWrite: 120, cacheStorage: 0 })
})
test('unsupported, unknown and unpriced combined writes never receive stacked prices', () => {
  for (const rules of [{ ...stacked, combinesWithCaching: false }, { ...stacked, combinesWithCaching: null },
    { ...stacked, cacheWriteSurchargePerMillion: undefined }, { ...stacked, cachedInputPricePerMillion: null }]) {
    assert.equal(report([{ ...base, caching: cache, batch: rules }]).summary.optimizedMonthlyCost, 540)
  }
})
test('incompatible discounts can operate on disjoint standard and batch requests', () => {
  const r = report([{ ...base, caching: cache, batch }], {}, [{ ...usage, batchCompatiblePercent: 50 }])
  const rows = r.workloads[0].ledger
  assert.deepEqual(rows.map(row => [row.channel, row.monthlyRequests, row.tokens.cacheRead]), [['standard',500,250000],['batch',500,0]])
  assert.equal(r.summary.optimizedMonthlyCost, 695)
})
test('capacity uses only designated remaining components and fraction', () => {
  const r = report([{ ...base, caching: cache, batch: stacked }], { capacity: { ...capacity, components: ['cacheWrite'], eligibleFraction: 0.5 } })
  assert.deepEqual([r.summary.optimizedMonthlyCostBeforeMeterline, r.summary.optimizedMonthlyCost], [450,438])
  assert.equal(r.workloads[0].ledger[0].eligibleCommittedCapacity, 60)
})
test('sequential waterfall reproduces the $1000 to $360 example with no overlapping claims', () => {
  const r = report([base, { ...lower, caching: cache, batch: stacked }], { capacity })
  assert.deepEqual(r.optimizationBreakdown.map(s => [s.before,s.monthlySavings,s.after]),
    [[1000,400,600],[600,60,540],[540,90,450],[450,90,360]])
  assert.deepEqual([r.summary.providerOptimizationSavings, r.summary.hypotheticalMeterlineSavings, r.summary.monthlySavings], [550,90,640])
  assert.equal(r.summary.optimizedAnnualCost, 4320)
  assert.equal(r.summary.annualSavings, 7680)
  assert.equal(r.topRecommendations.length, 3)
})
test('multiple workloads aggregate by cost and preserve separate identifiers and eligibility', () => {
  const inputs = [usage, { ...usage, provider: lower.provider, modelId: lower.id, monthlyRequests: 500 }]
  const r = report([base, lower], { capacity: { ...capacity, workloadIds: ['workload-2'] } }, inputs)
  assert.equal(r.summary.currentMonthlyCost, 1300)
  assert.equal(r.summary.optimizedMonthlyCost, 840)
  close(r.summary.savingsPercentage, 460/1300*100)
  assert.equal(r.summary.annualSavings, 5520)
  assert.equal(r.summary.hypotheticalMeterlineSavings, 60)
})
test('zero volume, zero token spend, zero prefix and zero batch fraction', () => {
  for (const change of [{monthlyRequests:0},{averageInputTokens:0,averageOutputTokens:0}]) {
    const r = report([{...base,caching:cache,batch:stacked}], { capacity }, [{...usage,...change}])
    assert.equal(r.summary.savingsPercentage, 0)
    assert.deepEqual(ids(r), [])
  }
  assert.equal(report([{...base,caching:cache,batch:stacked}], {}, [{...usage,repeatedPrefixPercent:0,batchCompatiblePercent:0}]).summary.monthlySavings, 0)
})
test('efficient models and models without quality evidence retain their deployment', () => {
  assert.equal(report([base, model('costlier',600)]).workloads[0].selectedStrategy, 'retain')
  const r = report([base, lower], {}, [usage], [])
  assert.equal(r.summary.monthlySavings, 0)
  assert.equal(r.alternativeStrategies[0].strategies.find(s => s.strategy === 'model-downgrade').status, 'quality-or-capability-rejected')
})
test('mutating inputs or catalog data is unnecessary for repeated deterministic reports', () => {
  const data = structuredClone({ inputs:[usage], prices:[base,{...lower,batch:stacked,caching:cache}], options:{capacity} })
  const copy = structuredClone(data)
  const run = () => report(data.prices, data.options, data.inputs)
  assert.deepEqual(run(), run())
  assert.deepEqual(copy, data)
})
test('cost-increasing cache writes and batch charges are rejected', () => {
  const r = report([{...base, caching:{...cache,writeSurchargePerMillion:1000},batch:{...batch,outputPricePerMillion:2000}}])
  assert.deepEqual(ids(r), [])
  assert.equal(r.summary.optimizedMonthlyCost, 1000)
})
test('ties prefer retain, then full replacement over deploying two models', () => {
  assert.equal(report([{...base,batch:{...batch,inputPricePerMillion:300}}, lower]).workloads[0].selectedStrategy, 'retain')
  assert.equal(report([base,lower], {routedPercent:100}).workloads[0].selectedStrategy, 'model-downgrade')
})
test('final price wins even when a replacement starts cheaper', () => {
  assert.equal(report([{...base,batch},lower]).workloads[0].selectedStrategy, 'retain')
  // Losing the compatible pool makes a cheaper nominal tariff worse after capacity.
  const r = report([{...base,batch:{...batch,inputPricePerMillion:480,outputPricePerMillion:960}}],
    {capacity:{...capacity,components:['standardInput','standardOutput']}})
  assert.deepEqual(ids(r), ['committed-capacity'])
})
test('floating-point reconciliation at maximum valid request volume', () => {
  const r = report([base,{...lower,batch:stacked,caching:cache}], {capacity}, [{...usage,monthlyRequests:Number.MAX_SAFE_INTEGER,batchCompatiblePercent:31.7}])
  close(r.summary.currentMonthlyCost-r.summary.optimizedMonthlyCost, r.summary.monthlySavings)
  close(r.optimizationBreakdown.reduce((n,s)=>n+s.monthlySavings,0),r.summary.monthlySavings)
  assert.equal(r.workloads[0].ledger.reduce((n,s)=>n+s.monthlyRequests,0), Number.MAX_SAFE_INTEGER)
})
test('invalid workload data, missing baseline rates and invalid options fail explicitly', () => {
  assert.throws(() => report([base], {}, [{ ...usage, monthlyRequests:-1 }]))
  assert.throws(() => report([{ ...base, inputPricePerMillion:null }]))
  assert.throws(() => report([base], { capacity:{discountRate:1.2} }))
})
test('combined writes use the active long-context band and requested retention', () => {
  const rule = { ...stacked, cacheWriteSurchargePerMillion: undefined, cacheWriteRates: [{ttlMinutes:5,pricePerMillion:280}] }
  const band = { aboveInputTokens:900,inputPricePerMillion:500,outputPricePerMillion:1000,
    caching:{...cache,writeRates:[{ttlMinutes:5,pricePerMillion:550}],writeSurchargePerMillion:null}, batch:rule }
  const r = report([{...base,pricingRules:[band]}], {cache:{ttlMinutes:5}})
  assert.equal(r.summary.optimizedMonthlyCost,470)
  assert.equal(r.workloads[0].ledger[0].pricingBandAboveInputTokens,900)
})

test('an expensive batch base receives only joint credit when the verified combined tariff wins', () => {
  const rule = { ...stacked, inputPricePerMillion: 600, outputPricePerMillion: 1000, cachedInputPricePerMillion: 0 }
  const r = report([{ ...base, batch: rule, caching: { ...cache, readPricePerMillion: 500 } }])
  assert.equal(r.summary.optimizedMonthlyCost, 800)
  assert.deepEqual(ids(r), ['batch-caching'])
  assert.equal(r.optimizationBreakdown[0].monthlySavings, 200)
})

test('an unqualified existing model can only contribute its untouched fallback ledger', () => {
  const r = report([{ ...base, batch, caching: cache }], { capacity }, [usage], [])
  assert.deepEqual(r.workloads[0].ledger, r.workloads[0].unoptimizedLedger)
  assert.equal(r.summary.optimizedMonthlyCost, 1000)
})
