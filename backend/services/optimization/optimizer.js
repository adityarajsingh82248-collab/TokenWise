import { z } from 'zod'
import { workloadsSchema } from '../../validators/workloads.js'
import { hasStandardRates, standardBand, tokenLimitIssue } from '../../../shared/pricing.js'
import { calculateCosts } from '../costEngine.js'
import { fitsRequest, qualityEligible } from '../recommendationEngine.js'
import { modelDowngrade } from './modelDowngrade.js'
import { intelligentRouting, verifiedQuality } from './intelligentRouting.js'
import { priceSegment, verifiedCatalog } from './pricingSegment.js'
import { components, ledgerRow, percent, reconcile, sum, unique } from './costLedger.js'
import { choosePlan, optimizeSegment } from './segmentPlans.js'
import { breakdown, recommendations, summary } from './optimizationReport.js'

const fraction = z.number().min(0).max(1)
const percentage = z.number().min(0).max(100)
const settingsSchema = z.strictObject({
  allowFullReplacement: z.boolean().default(true), routedPercent: percentage.default(25),
  cache: z.strictObject({
    cacheHitPercent: percentage.optional(), ttlMinutes: z.int().positive().optional(), pricingDate: z.iso.date().optional(),
    cacheMode: z.enum(['prefix', 'stored-object']).optional(), storedTokenHours: z.number().nonnegative().optional(),
  }).prefault({}),
  batch: z.strictObject({
    endpointEligible: z.boolean().optional(), endpoint: z.string().min(1).optional(), completionWindowHours: z.int().positive().optional(),
  }).prefault({}),
  capacity: z.strictObject({
    components: z.array(z.enum(components)).default([]), eligibleFraction: fraction.default(1),
    discountRate: fraction.optional(), compatibility: z.enum(['unknown', 'compatible', 'incompatible']).default('unknown'),
    modelIds: z.array(z.string()).optional(), workloadIds: z.array(z.string()).optional(),
  }).prefault({}),
})

function qualityCheck(model, w, quality) {
  const profile = quality.find(p => p.modelId === model.id)
  return qualityEligible(profile?.taskQuality[w.taskType], w.qualityRequirement) && fitsRequest(model, profile, w)
}

// Explain why a missing recommendation could not enter comparison.
function rejection(w, baseline, catalog, quality) {
  let restricted = false
  let unavailable = false
  for (const model of catalog) {
    if (model.id === w.modelId) continue
    if (!hasStandardRates(model) || !hasStandardRates(standardBand(model, w.averageInputTokens))) {
      unavailable = true
      continue
    }
    if (tokenLimitIssue(model, w.averageInputTokens, w.averageOutputTokens)) {
      restricted = true
      continue
    }
    const trial = { ...w, modelId: model.id, provider: model.provider }
    if (calculateCosts([trial], catalog).monthlyCost < baseline.monthlyCost && !qualityCheck(model, w, quality)) restricted = true
  }
  if (restricted) return 'quality-or-capability-rejected'
  return unavailable ? 'unsupported' : 'no-savings'
}

function evaluate(strategy, allocations, details, context) {
  const { id, w, baseline, settings, catalog } = context
  const segments = allocations.map(allocation => optimizeSegment(id, w, allocation, settings, catalog))
  const rows = segments.flatMap(s => s.rows)
  if (sum(rows.map(r => r.monthlyRequests)) !== w.monthlyRequests) throw new Error('Request volume changed during optimization.')
  reconcile(sum(rows.map(r => r.tokens.standardInput + r.tokens.batchInput + r.tokens.cacheRead + r.tokens.cacheWrite)),
    w.monthlyRequests * w.averageInputTokens)
  reconcile(sum(rows.map(r => r.tokens.output)), w.monthlyRequests * w.averageOutputTokens)
  const beforeMeterline = sum(rows.map(r => r.beforeMeterline))
  const final = sum(rows.map(r => r.remainingExpenditure))
  const appliedOptimizations = breakdown(id, baseline, strategy, rows, details)
  return {
    strategy, allocations, segments, ledger: rows, beforeMeterline, final, appliedOptimizations,
    assumptions: unique([...details.assumptions, ...rows.flatMap(r => r.assumptions)]),
    warnings: unique([...details.warnings, ...rows.flatMap(r => r.warnings)]),
    reasoning: details.reasoning,
  }
}

function optimizeWorkload(context, downgrade, routing, quality) {
  const { id, w, baseline, catalog, settings } = context
  const original = catalog.find(m => m.id === w.modelId)
  const currentQuality = qualityCheck(original, w, quality)
  const allocations = [{ modelId: w.modelId, monthlyRequests: w.monthlyRequests }]
  const baselineRow = ledgerRow(id, priceSegment(w, {}, catalog), 'standard', baseline, null,
    { components: [], eligibleFraction: 0, compatibility: 'incompatible' })
  baselineRow.assumptions = ['Standard pricing for the original deployment.']
  baselineRow.warnings = []
  const retainDetails = {
    assumptions: ['The current deployment is the operational fallback.'],
    warnings: currentQuality ? [] : ['The current model fails task evidence or capability checks. Only its unoptimized baseline is available as a fallback.'],
    reasoning: ['Retain the original model and evaluate its supported pricing options.'],
  }
  const fallback = {
    ...retainDetails, strategy: 'retain', allocations, ledger: [baselineRow], segments: [],
    beforeMeterline: baseline.monthlyCost, final: baseline.monthlyCost, appliedOptimizations: [],
    reasoning: ['Preserve the unoptimized original deployment.'],
  }
  const retain = currentQuality ? evaluate('retain', allocations, retainDetails, context) : fallback
  const plans = [retain.final <= fallback.final ? retain : fallback]
  const excluded = []
  const reason = downgrade.alternatives.length ? null : rejection(w, baseline, catalog, quality)
  if (settings.allowFullReplacement && downgrade.alternatives.length) {
    plans.push(evaluate('model-downgrade', [{ modelId: downgrade.recommendedModel.id, monthlyRequests: w.monthlyRequests }], downgrade, context))
  } else excluded.push({ strategy: 'model-downgrade', status: settings.allowFullReplacement ? reason : 'excluded-by-policy', reasoning: downgrade.reasoning })
  if (routing.eligible) {
    plans.push(evaluate('intelligent-routing', routing.segments.map(({ modelId, monthlyRequests }) => ({ modelId, monthlyRequests })), routing, context))
  } else excluded.push({
    strategy: 'intelligent-routing',
    status: w.monthlyRequests && settings.routedPercent && !currentQuality ? 'quality-or-capability-rejected' : reason ?? 'no-savings',
    reasoning: routing.reasoning,
  })
  const winner = choosePlan(plans)
  const alternatives = plans.map(p => ({
    strategy: p.strategy, status: p === winner ? 'selected' : 'available-unselected', allocations: p.allocations,
    optimizedMonthlyCostBeforeMeterline: p.beforeMeterline, optimizedMonthlyCost: p.final,
    appliedOptimizations: p.appliedOptimizations, reasoning: p.reasoning,
    segmentScenarios: p.segments.map(s => ({ modelId: s.modelId, selected: s.id, alternatives: s.alternatives, eligibility: s.observations })),
  }))
  const monthlySavings = baseline.monthlyCost - winner.final
  reconcile(sum(winner.appliedOptimizations.map(s => s.monthlySavings)), monthlySavings, baseline.monthlyCost)
  if (monthlySavings < 0 || winner.final < 0) throw new RangeError('Optimization increased expenditure.')
  return {
    workloadId: id, originalModelId: baseline.modelId, originalProvider: baseline.provider,
    originalInputCost: baseline.inputCost, originalOutputCost: baseline.outputCost, currentMonthlyCost: baseline.monthlyCost,
    currentAnnualCost: baseline.annualCost, optimizedMonthlyCostBeforeMeterline: winner.beforeMeterline,
    optimizedMonthlyCost: winner.final, optimizedAnnualCost: winner.final * 12, monthlySavings, annualSavings: monthlySavings * 12,
    savingsPercentage: percent(monthlySavings, baseline.monthlyCost), selectedStrategy: winner.strategy,
    selectedAllocation: winner.allocations, unoptimizedLedger: [baselineRow], ledger: winner.ledger, appliedOptimizations: winner.appliedOptimizations,
    alternativeStrategies: [...alternatives, ...excluded], alternativeModels: downgrade.alternatives,
    assumptions: winner.assumptions, warnings: winner.warnings,
  }
}

/** Compare mutually exclusive allocations of validated workloads using trusted catalog inputs. */
export function optimizeWorkloads(inputs, options = {}, catalog = verifiedCatalog, quality = verifiedQuality) {
  const validated = workloadsSchema.parse(inputs)
  const settings = settingsSchema.parse(options)
  const baseline = calculateCosts(validated, catalog)
  if (!Number.isFinite(baseline.annualCost)) throw new RangeError('Baseline expenditure exceeds numeric range.')
  const downgrades = modelDowngrade(validated, catalog, quality)
  const routes = intelligentRouting(validated, { routedPercent: settings.routedPercent }, catalog, quality)
  const workloads = validated.map((w, i) => optimizeWorkload({
    id: 'workload-' + (i + 1), w, baseline: baseline.workloads[i], settings, catalog,
  }, downgrades[i], routes[i], quality))
  const totals = summary(workloads)
  reconcile(totals.currentMonthlyCost, baseline.monthlyCost)
  const requests = values => values.reduce((n, row) => n + BigInt(row.monthlyRequests), 0n)
  if (requests(validated) !== requests(workloads.flatMap(w => w.ledger))) throw new Error('Report request volume changed.')
  return {
    currency: 'USD', summary: totals, workloads, optimizationBreakdown: workloads.flatMap(w => w.appliedOptimizations),
    topRecommendations: recommendations(workloads),
    alternativeModels: workloads.map(w => ({ workloadId: w.workloadId, models: w.alternativeModels })),
    alternativeStrategies: workloads.map(w => ({ workloadId: w.workloadId, strategies: w.alternativeStrategies })),
    assumptions: unique(workloads.flatMap(w => w.assumptions)), warnings: unique(workloads.flatMap(w => w.warnings)),
    metadata: { methodologyVersion: '2.5', pricingVersion: catalog.map(m => m.lastVerified).filter(Boolean).sort().at(-1) ?? 'supplied-catalog' },
  }
}
