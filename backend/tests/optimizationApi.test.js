import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { app } from '../app.js'
import { optimizeWorkloads } from '../services/optimization/optimizer.js'
import { optimizationLimits } from '../validators/optimization.js'

let server, url
const usage = { name: 'Support', provider: 'Anthropic', modelId: 'claude-opus-5-5', monthlyRequests: 1000,
  averageInputTokens: 1000, averageOutputTokens: 500, taskType: 'Summarization', qualityRequirement: 'Good enough is fine',
  repeatedPrefixPercent: 0, batchCompatiblePercent: 0 }
before(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  url = 'http://127.0.0.1:' + server.address().port + '/api/optimize'
})
after(() => new Promise(resolve => server.close(resolve)))
const send = (body, type = 'application/json') => fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body })
const post = data => send(JSON.stringify(data))

test('optimization API prices a valid workload using its offline catalog and engine', async () => {
  const res = await post([{ ...usage, id: 'support-a' }])
  assert.equal(res.status, 200)
  const r = await res.json()
  assert.deepEqual(r.summary, optimizeWorkloads([usage]).summary)
  assert.equal(r.workloads[0].clientId, 'support-a')
  assert.equal(r.workloads[0].workloadId, 'workload-1')
  assert.equal(r.workloads[0].ledger, undefined)
  assert.ok(r.metadata.methodologyVersion && r.metadata.pricingVersion)
  assert.equal(r.summary.annualSavings, r.summary.monthlySavings * 12)
  assert.ok(r.topRecommendations.length <= 3)
})

test('multiple workloads retain order and only applied savings enter totals', async () => {
  const res = await post([usage, { ...usage, name: 'Second', monthlyRequests: 2000, batchCompatiblePercent: 25 }])
  assert.equal(res.status, 200)
  const r = await res.json()
  assert.deepEqual(r.workloads.map(w => w.workloadId), ['workload-1', 'workload-2'])
  const applied = r.optimizationBreakdown.reduce((n, s) => n + s.monthlySavings, 0)
  assert.ok(Math.abs(applied - r.summary.monthlySavings) < 1e-10)
  assert.equal(r.summary.currentMonthlyCost - r.summary.optimizedMonthlyCost, r.summary.monthlySavings)
  assert.equal(r.summary.hypotheticalMeterlineSavings, 0)
})

for (const [label, data] of [
  ['payload object', {workloads:[usage]}], ['empty array', []], ['unknown model', [{...usage, modelId:'unlisted'}]],
  ['provider mismatch', [{...usage, provider:'Groq'}]], ['bad quality', [{...usage,qualityRequirement:'Anything'}]],
  ['bad task', [{...usage,taskType:'Other'}]], ['bad percentages', [{...usage,repeatedPrefixPercent:101,batchCompatiblePercent:-1}]],
  ['negative tokens', [{...usage,averageInputTokens:-1}]], ['unsafe volume', [{...usage,monthlyRequests:Number.MAX_SAFE_INTEGER+1}]],
  ['excess average', [{...usage,averageOutputTokens:optimizationLimits.averageTokens+1}]],
  ['workload count limit', Array(optimizationLimits.workloads+1).fill(usage)],
  ['invalid ID', [{...usage,id:'bad id'}]], ['duplicate IDs', Array(2).fill({...usage,id:'same'})],
  ['client prices', [{...usage,inputPricePerMillion:0}]], ['client discount', [{...usage,discountRate:1}]],
  ['client quality tiers', [{...usage,qualityTier:'Frontier'}]], ['client savings', [{...usage,monthlySavings:1000}]],
]) test('optimization API rejects ' + label, async () => {
  const res = await post(data)
  assert.equal(res.status, 422)
  const { error } = await res.json()
  assert.equal(error.code, 'INVALID_WORKLOAD')
  assert.ok(error.message && error.issues.length)
  assert.equal(error.stack, undefined)
})

test('zero volume and efficient deployments have finite zero savings', async () => {
  for (const w of [{ ...usage, monthlyRequests: 0 }, { ...usage, provider:'OpenAI', modelId:'gpt-6-luna', taskType:'Chat', qualityRequirement:'Must stay frontier' }]) {
    const res = await post([w])
    assert.equal(res.status, 200)
    const r = await res.json()
    assert.equal(r.summary.monthlySavings, 0)
    assert.equal(r.summary.savingsPercentage, 0)
  }
})

test('HTTP parse, size, media type and non-finite inputs produce structured errors', async () => {
  for (const [raw,type,status] of [['{','application/json',400],[' '.repeat(262145),'application/json',413],['[]','text/plain',415],
    [JSON.stringify([usage]).replace('"monthlyRequests":1000','"monthlyRequests":1e999'),'application/json',422]]) {
    const res = await send(raw,type)
    assert.equal(res.status,status)
    assert.ok((await res.json()).error.code)
  }
})
