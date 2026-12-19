import { optimizeWorkloads } from '../services/optimization/optimizer.js'
import { optimizationRequest } from '../validators/optimization.js'

export function optimize(req, res) {
  if (!req.is('application/json')) {
    return res.status(415).json({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Send the workloads as application/json.' } })
  }
  const rows = optimizationRequest.parse(req.body)
  const inputs = rows.map(row => {
    const input = { ...row }
    delete input.id
    return input
  })
  const report = optimizeWorkloads(inputs)
  const workloads = report.workloads.map((w, i) => ({
    workloadId: w.workloadId, clientId: rows[i].id ?? null, originalModelId: w.originalModelId,
    originalProvider: w.originalProvider, originalInputCost: w.originalInputCost, originalOutputCost: w.originalOutputCost,
    currentMonthlyCost: w.currentMonthlyCost, currentAnnualCost: w.currentAnnualCost,
    optimizedMonthlyCostBeforeMeterline: w.optimizedMonthlyCostBeforeMeterline,
    optimizedMonthlyCost: w.optimizedMonthlyCost, optimizedAnnualCost: w.optimizedAnnualCost,
    monthlySavings: w.monthlySavings, annualSavings: w.annualSavings, savingsPercentage: w.savingsPercentage,
    selectedStrategy: w.selectedStrategy, selectedAllocation: w.selectedAllocation, assumptions: w.assumptions, warnings: w.warnings,
  }))
  const alternativeStrategies = report.alternativeStrategies.map(({ workloadId, strategies }) => ({
    workloadId, strategies: strategies.map(({ strategy, status, reasoning, allocations, optimizedMonthlyCostBeforeMeterline, optimizedMonthlyCost }) =>
      ({ strategy, status, reasoning, allocations, optimizedMonthlyCostBeforeMeterline, optimizedMonthlyCost })),
  }))
  const json = JSON.stringify({ ...report, workloads, alternativeStrategies }, (_key, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('Non-finite report value.')
    return value
  })
  res.set('Cache-Control', 'no-store').type('json').send(json)
}
