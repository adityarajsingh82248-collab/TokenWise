import { taskTypes } from '../../validators/workloads.js'

export const request = {
  name: 'Fixture workload', provider: 'Current host', modelId: 'current',
  monthlyRequests: 1000, averageInputTokens: 1000, averageOutputTokens: 500,
  taskType: 'Chat', qualityRequirement: 'Good enough is fine',
  repeatedPrefixPercent: 90, batchCompatiblePercent: 100,
}
export function model(id, price, extras = {}) {
  return { id, name: id, provider: id === 'current' ? 'Current host' : 'Other host',
    inputPricePerMillion: price, outputPricePerMillion: price * 2, pricingRules: [],
    contextWindow: { combinedTokens: 2000 }, ...extras }
}
export function assessment(id, tier) {
  return { tier, confidence: 'medium', reasoning: 'Synthetic task evidence for tests.',
    evidence: [{ benchmark: 'Fixture evaluation', modelVersion: id, source: 'Fixture',
      url: 'https://example.org/test', verifiedOn: '2025-01-01', result: 'Synthetic result.' }] }
}
export function profile(id, tier, task = 'Chat') {
  return { modelId: id, toolUse: null, taskQuality: {
    ...Object.fromEntries(taskTypes.map(name => [name, null])), [task]: assessment(id, tier),
  } }
}
export const catalog = [model('current', 10), model('frontier', 8), model('mid', 3), model('small', 1)]
export const quality = [profile('current', 'Frontier'), profile('frontier', 'Frontier'), profile('mid', 'Mid-tier'), profile('small', 'Small')]
