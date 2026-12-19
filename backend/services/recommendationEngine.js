import { calculateCosts } from './costEngine.js'
import { assessmentSchema } from '../validators/quality.js'
import { hasStandardRates, standardBand, tokenLimitIssue } from '../../shared/pricing.js'

const allowedTiers = new Map([
  ['Must stay frontier', ['Frontier']],
  ['Good enough is fine', ['Frontier', 'Mid-tier']],
  ['Cheapest that works', ['Frontier', 'Mid-tier', 'Small']],
])

export function taskClassification(quality, modelId, task) {
  return quality.find(entry => entry.modelId === modelId)?.taskQuality[task] ?? null
}

export function qualityEligible(assessment, requirement) {
  return Boolean(allowedTiers.get(requirement)?.includes(assessment?.tier)
    && ['medium', 'high'].includes(assessment.confidence)
    && assessmentSchema.safeParse(assessment).success)
}

export function fitsRequest(model, profile, workload) {
  const { averageInputTokens: input, averageOutputTokens: output, taskType } = workload
  if (taskType === 'Agentic / Multi-step' && profile.toolUse !== true) return false
  if (profile.outputLimit != null && output > profile.outputLimit) return false
  if (tokenLimitIssue(model, input, output)) return false
  const window = model.contextWindow
  if (window?.combinedTokens != null || (window?.maxInputTokens != null && window?.maxOutputTokens != null)) return true
  // Interpret only plain rounded combined-window labels for candidate screening.
  const match = /^(\d+(?:\.\d+)?)([KM])$/.exec(window?.published ?? '')
  return Boolean(match && input + output <= Number(match[1]) * (match[2] === 'M' ? 1_000_000 : 1000))
}

/** Rank substitutes for one validated workload using its cost-engine baseline. */
export function rankAlternatives(workload, currentCost, catalog, quality) {
  const alternatives = []
  for (const model of catalog) {
    if (model.id === workload.modelId || !hasStandardRates(model)) continue
    const profile = quality.find(entry => entry.modelId === model.id)
    const assessment = profile?.taskQuality[workload.taskType]
    if (!qualityEligible(assessment, workload.qualityRequirement)) continue
    if (!fitsRequest(model, profile, workload)) continue
    if (!hasStandardRates(standardBand(model, workload.averageInputTokens))) continue

    const candidate = { ...workload, modelId: model.id, provider: model.provider }
    const { monthlyCost } = calculateCosts([candidate], catalog)
    if (monthlyCost >= currentCost) continue
    alternatives.push({
      id: model.id, provider: model.provider, monthlyCost, monthlySavings: currentCost - monthlyCost,
      taskQualityTier: assessment.tier, confidence: assessment.confidence,
      reasoning: [assessment.reasoning, `Meets “${workload.qualityRequirement}” for ${workload.taskType} at a lower monthly cost.`],
      evidence: assessment.evidence, warnings: model.rateNote ? [model.rateNote] : [],
    })
  }
  alternatives.sort((a, b) => a.monthlyCost - b.monthlyCost || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return alternatives.slice(0, 3)
}
