import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogSchema } from '../validators/catalog.js'
import { standardBand, tokenLimitIssue } from '../../shared/pricing.js'
import { toPayload, workloadErrors } from '../../frontend/src/utils/workload.js'

const fixture = {
  id: 'fixture-v1', provider: 'Fixture', name: 'Fixture V1', tier: 'Small', currency: 'USD',
  inputPricePerMillion: 0, outputPricePerMillion: 3,
  caching: { supported: null, readPricePerMillion: null, writeRates: [], writeSurchargePerMillion: null, minimumTokens: null, conditions: [] },
  batch: { supported: false, inputPricePerMillion: null, outputPricePerMillion: null, cachedInputPricePerMillion: null, combinesWithCaching: null, conditions: [] },
  pricingRules: [], contextWindow: null,
  sources: ['https://example.org/fixture'], lastVerified: '2025-01-01',
}
const band = { aboveInputTokens: 100, inputPricePerMillion: 2, outputPricePerMillion: 6, caching: fixture.caching, batch: fixture.batch }
const valid = (...models) => catalogSchema.safeParse(models).success

test('accepts explicit zero, nullable unavailable prices and documented context bands', () => {
  assert.ok(valid({ ...fixture, pricingRules: [band] }))
  assert.ok(valid({ ...fixture, inputPricePerMillion: null, outputPricePerMillion: null, lastVerified: null }))
})
test('requires unique stable IDs, rate keys, verified dates and nonnegative finite numbers', () => {
  assert.equal(valid(fixture, { ...fixture, provider: 'Another host' }), false)
  for (const change of [{ inputPricePerMillion: undefined }, { outputPricePerMillion: -1 }, { inputPricePerMillion: Infinity }, { inputPricePerMillion: '0' }, { currency: 'EUR' }, { lastVerified: '2025-02-30' }, { lastVerified: null }, { sources: [] }]) {
    assert.equal(valid({ ...fixture, ...change }), false)
  }
})
test('rejects contradictory discount metadata and ambiguous band ordering', () => {
  for (const change of [
    { caching: { ...fixture.caching, supported: true } },
    { batch: { ...fixture.batch, inputPricePerMillion: 0 } },
    { batch: { ...fixture.batch, combinesWithCaching: true } },
    { pricingRules: [band, band] },
    { pricingRules: [band, { ...band, aboveInputTokens: 90 }] },
  ]) assert.equal(valid({ ...fixture, ...change }), false)
})
test('a saved draft retains its ID and has the same pricing boundary in the form and engine', () => {
  const model = { ...fixture, pricingRules: [band] }
  const catalog = { providers: [model.provider], models: [model], taskTypes: ['Chat'], qualityRequirements: ['Good enough is fine'] }
  const draft = { key: 'browser-key', name: ' Saved ', provider: model.provider, modelId: model.id, monthlyRequests: '1000', averageInputTokens: '101', averageOutputTokens: '0', taskType: 'Chat', qualityRequirement: 'Good enough is fine', repeatedPrefixPercent: '0', batchCompatiblePercent: '0' }
  assert.deepEqual(workloadErrors([draft], catalog), {})
  const payload = toPayload(draft)
  assert.equal(payload.modelId, draft.modelId)
  assert.equal(payload.averageOutputTokens, 0)
  assert.equal(payload.key, undefined)
  assert.equal(standardBand(model, payload.averageInputTokens), band)
  assert.equal(standardBand(model, 100), model)
  assert.ok(workloadErrors([{ ...draft, modelId: 'retired' }], catalog)['0.modelId'])
})
test('checks exact input, output and combined limits without interpreting rounded provider labels', () => {
  const model = { ...fixture, contextWindow: { combinedTokens: 200, maxInputTokens: 180, maxOutputTokens: 100 } }
  assert.equal(tokenLimitIssue(model, 150, 50), undefined)
  assert.equal(tokenLimitIssue(model, 181, 0)[0], 'averageInputTokens')
  assert.equal(tokenLimitIssue(model, 10, 101)[0], 'averageOutputTokens')
  assert.equal(tokenLimitIssue(model, 180, 21)[0], 'averageOutputTokens')
})
