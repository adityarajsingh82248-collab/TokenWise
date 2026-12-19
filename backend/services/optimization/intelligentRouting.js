import { z } from 'zod'
import qualitySnapshot from '../../data/qualityTiers.json' with { type: 'json' }
import { validateQualityDataset } from '../../validators/quality.js'
import { workloadsSchema } from '../../validators/workloads.js'
import { fitsRequest, qualityEligible, rankAlternatives } from '../recommendationEngine.js'
import { priceSegment, savings, segmentOptions, verifiedCatalog } from './pricingSegment.js'

export const verifiedQuality = validateQualityDataset(qualitySnapshot, verifiedCatalog)
const percentage = z.number().min(0).max(100)
const scenarioSchema = segmentOptions.extend({
  routedPercent: percentage.default(25),
  retainedPercent: percentage.optional(),
}).refine(scenario => scenario.retainedPercent === undefined
  || Math.abs(scenario.routedPercent + scenario.retainedPercent - 100) <= 100 * Number.EPSILON,
{ message: 'Routed and retained percentages must sum to 100.' })

function describeSegment({ selected, cost, rates }, totalRequests) {
  return {
    provider: selected.provider, modelId: selected.modelId, monthlyRequests: selected.monthlyRequests,
    requestPercentage: totalRequests ? selected.monthlyRequests / totalRequests * 100 : 0,
    averageInputTokens: selected.averageInputTokens, averageOutputTokens: selected.averageOutputTokens,
    inputCost: cost.inputCost, outputCost: cost.outputCost, monthlyCost: cost.monthlyCost,
    pricing: {
      aboveInputTokens: rates.aboveInputTokens ?? null,
      inputPricePerMillion: cost.inputPricePerMillion, outputPricePerMillion: cost.outputPricePerMillion,
      rateNote: cost.rateNote ?? null,
    },
  }
}

function routeWorkload(workload, scenario, catalog, quality) {
  const baseline = priceSegment(workload, scenario, catalog)
  const { selected, cost, model } = baseline
  const volume = selected.monthlyRequests
  const result = {
    technique: 'intelligent-routing', workloadName: selected.name, currency: 'USD', eligible: false,
    baselineModelId: model.id, originalMonthlyCost: cost.monthlyCost, optimizedMonthlyCost: cost.monthlyCost,
    monthlySavings: 0, annualSavings: 0, savingsPercentage: 0,
    segments: [describeSegment(baseline, volume)],
    assumptions: [
      `Scenario assumes ${scenario.routedPercent}% of requests can use the cheaper model. Both segments use the supplied average token lengths and standard rates.`,
      'Annual savings assume twelve identical months. Router overhead and retries are excluded.',
    ],
    warnings: ['Production routing requires evaluation on actual requests, complexity classification and ongoing quality monitoring.'],
  }
  const retain = reason => ({ ...result, reasoning: [reason] })
  const routed = scenario.routedPercent === 100 ? volume : Math.floor(volume * scenario.routedPercent / 100)
  if (!routed || !cost.monthlyCost) return retain('The scenario has zero baseline spend or no whole requests to route.')

  const profile = quality.find(entry => entry.modelId === model.id)
  if (!qualityEligible(profile?.taskQuality[selected.taskType], selected.qualityRequirement)
      || !fitsRequest(model, profile, selected)) {
    return retain('The baseline lacks qualifying task evidence, capability or context for this routing scenario.')
  }
  const [candidate] = rankAlternatives(selected, cost.monthlyCost, catalog, quality)
  if (!candidate) return retain('No cheaper model meets the task quality, capability, context and pricing requirements.')

  const allocate = (modelId, segmentRequests) => describeSegment(
    priceSegment(selected, { modelId, segmentRequests }, catalog), volume)
  const segments = [allocate(candidate.id, routed)]
  if (routed < volume) segments.push(allocate(model.id, volume - routed))
  const optimizedMonthlyCost = segments.reduce((sum, segment) => sum + segment.monthlyCost, 0)
  const monthlySavings = savings(cost.monthlyCost, optimizedMonthlyCost)
  if (!monthlySavings) return retain('The allocation has no positive cost reduction at this volume.')
  return {
    ...result, eligible: true, segments, optimizedMonthlyCost, monthlySavings,
    annualSavings: monthlySavings * 12, savingsPercentage: monthlySavings / cost.monthlyCost * 100,
    reasoning: [`Allocated ${routed} requests to ${candidate.id}, the lowest-cost qualifying model for ${selected.taskType}.`, ...candidate.reasoning],
    evidence: candidate.evidence,
  }
}

/** Evaluate one caller-selected scenario per workload, in input order, at standard prices. */
export function intelligentRouting(workloads, options = {}, catalog = verifiedCatalog, quality = verifiedQuality) {
  const scenario = scenarioSchema.parse(options)
  return workloadsSchema.parse(workloads).map(workload => routeWorkload(workload, scenario, catalog, quality))
}
