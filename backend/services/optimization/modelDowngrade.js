import snapshot from '../../data/models.json' with { type: 'json' }
import qualitySnapshot from '../../data/qualityTiers.json' with { type: 'json' }
import { catalogSchema } from '../../validators/catalog.js'
import { workloadsSchema } from '../../validators/workloads.js'
import { validateQualityDataset } from '../../validators/quality.js'
import { calculateCosts } from '../costEngine.js'
import { rankAlternatives, taskClassification } from '../recommendationEngine.js'

const verifiedCatalog = catalogSchema.parse(snapshot)
const verifiedQuality = validateQualityDataset(qualitySnapshot, verifiedCatalog)

/** Estimate model substitution alone. Invalid baselines fail the entire request. */
export function modelDowngrade(workloads, catalog = verifiedCatalog, quality = verifiedQuality) {
  const validated = workloadsSchema.parse(workloads)
  const baseline = calculateCosts(validated, catalog)
  return validated.map((workload, index) => {
    const { monthlyCost, rateNote } = baseline.workloads[index]
    const assessment = taskClassification(quality, workload.modelId, workload.taskType)
    const currentModel = {
      id: workload.modelId, provider: workload.provider, monthlyCost,
      taskQualityTier: assessment?.tier ?? null, confidence: assessment?.confidence ?? null,
    }
    const alternatives = monthlyCost === 0 ? [] : rankAlternatives(workload, monthlyCost, catalog, quality)
    const best = alternatives[0]
    const monthlySavings = best?.monthlySavings ?? 0
    return {
      workloadName: workload.name, taskType: workload.taskType, qualityRequirement: workload.qualityRequirement,
      currency: 'USD', currentModel, recommendedModel: best ?? currentModel, alternatives,
      monthlySavings, annualSavings: monthlySavings * 12,
      savingsPercentage: monthlyCost > 0 ? monthlySavings / monthlyCost * 100 : 0,
      reasoning: best?.reasoning ?? [monthlyCost === 0 ? 'Current expenditure is zero.' : 'No cheaper model met the evidence, capability and pricing requirements.'],
      evidence: best?.evidence ?? assessment?.evidence ?? [],
      assumptions: ['Same monthly request volume and average billable tokens on each provider. Twelve identical months. Each workload occupies one pricing band.'],
      warnings: [...new Set([rateNote, ...(best?.warnings ?? []), 'Evaluate the candidate on your actual workload before production migration. Tokenization, reasoning effort, tool support and peak request lengths can differ.'].filter(Boolean))],
    }
  })
}
