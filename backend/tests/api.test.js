import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { app } from '../app.js'

let server, base, sample, catalog
before(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port + '/api'
  catalog = await (await fetch(base + '/models')).json()
  const model = catalog.models[0]
  sample = { name: 'Test', provider: model.provider, modelId: model.id, monthlyRequests: 1000, averageInputTokens: 500, averageOutputTokens: 100, taskType: catalog.taskTypes[0], qualityRequirement: catalog.qualityRequirements[0], repeatedPrefixPercent: 0, batchCompatiblePercent: 100 }
})

test('every verified catalog selection accepts the original workload payload', async () => {
  const available = catalog.models.filter(m => m.inputPricePerMillion !== null && m.outputPricePerMillion !== null)
  const workloads = available.map(m => ({ ...sample, provider: m.provider, modelId: m.id, monthlyRequests: 1000, averageInputTokens: 1000, averageOutputTokens: 0 }))
  const response = await post(JSON.stringify(workloads))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.deepEqual(result.workloads.map(w => w.modelId), available.map(m => m.id))
  assert.deepEqual(result.workloads.map(w => w.inputCost), available.map(m => m.inputPricePerMillion))
  assert.equal(result.outputCost, 0)
})

test('rejects unavailable selections, client tariff rules and invalid token counts', async () => {
  for (const change of [{ modelId: 'missing-model' }, { pricingRules: [] }, { modelId: 'missing', outputPricePerMillion: 0 }, { averageOutputTokens: -0.1 }, { monthlyRequests: null }, { batchCompatiblePercent: -1 }]) {
    const response = await post(JSON.stringify([{ ...sample, ...change }]))
    assert.equal(response.status, 422)
  }
})
after(() => new Promise(resolve => server.close(resolve)))
const post = body => fetch(base + '/calculate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })

test('healthy API returns totals from its catalog', async () => {
  assert.equal((await (await fetch(base + '/health')).json()).status, 'ok')
  const response = await post(JSON.stringify([sample]))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).workloadCount, 1)
})
test('rejects malformed bodies and invalid workload fields', async () => {
  assert.equal((await post('{')).status, 400)
  for (const data of [[], {}, [{ ...sample, monthlyRequests: -1 }], [{ ...sample, monthlyRequests: 1.5 }], [{ ...sample, repeatedPrefixPercent: 101 }], [{ ...sample, averageInputTokens: '' }], [{ ...sample, inputPricePerMillion: 0 }], [{ ...sample, provider: 'Other' }]]) {
    const res = await post(JSON.stringify(data))
    assert.equal(res.status, 422)
    assert.ok((await res.json()).error.issues.length)
  }
})
