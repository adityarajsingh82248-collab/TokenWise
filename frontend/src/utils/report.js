import { z } from 'zod'

// Keep only the fields rendered on /results. The HTTP report also carries alternative strategies.
const amount = z.number().nonnegative()
const strings = z.array(z.string())
const totals = {
  currentMonthlyCost: amount, optimizedMonthlyCost: amount, monthlySavings: amount, savingsPercentage: amount,
}
const view = z.object({
  summary: z.object({ ...totals, annualSavings: amount, providerOptimizationSavings: amount,
    hypotheticalMeterlineSavings: amount, optimizedMonthlyCostBeforeMeterline: amount }),
  workloads: z.array(z.object({ ...totals, workloadId: z.string(), clientId: z.string(), originalModelId: z.string(),
    originalProvider: z.string(), selectedStrategy: z.string(), selectedAllocation: z.array(z.object({ modelId: z.string(), monthlyRequests: amount })) })).min(1),
  optimizationBreakdown: z.array(z.object({ technique: z.string(), name: z.string(), explanation: z.string(), affectedWorkloads: strings,
    monthlySavings: amount, annualSavings: amount, assumptions: strings })),
  topRecommendations: z.array(z.object({ title: z.string(), explanation: z.string(), includedInSelectedPlan: z.boolean(),
    monthlySavings: amount, annualSavings: amount, affectedWorkloads: strings, implementationConsiderations: strings,
    qualityImplications: z.string(), mutuallyExclusiveWith: strings })).max(3),
  assumptions: strings, warnings: strings, metadata: z.object({ pricingVersion: z.string(), methodologyVersion: z.string() }),
})
const key = 'tokenwise.report.v1'

export function readReport(revision) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(key))
    return stored?.revision === revision ? view.parse(stored.report) : null
  } catch { return null }
}

export function saveReport(response, revision) {
  const parsed = view.safeParse(response)
  if (!parsed.success) throw new Error('The API returned an incomplete report. Please retry the estimate.')
  try { sessionStorage.setItem(key, JSON.stringify({ revision, report: parsed.data })) } catch { /* Memory still supports navigation. */ }
  return parsed.data
}

export function clearReport() {
  try { sessionStorage.removeItem(key) } catch { /* Storage is optional. */ }
}
