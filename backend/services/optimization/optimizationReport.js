import { percent, reconcile, sum, unique } from './costLedger.js'

const techniques = {
  'model-downgrade': ['Switch to a cheaper suitable model', 'Evaluate task quality and token usage on representative requests.'],
  'intelligent-routing': ['Route simpler requests to a cheaper model', 'Validate complexity classification and monitor both model segments.'],
  'batch-processing': ['Move compatible requests to batch processing', 'Confirm endpoint support and asynchronous completion windows.'],
  'prompt-caching': ['Enable prompt caching', 'Measure exact-prefix hits within the selected retention period.'],
  'batch-caching': ['Cache prefixes within batch jobs', 'Confirm the active joint read and write tariff and measure batch cache hits.'],
  'committed-capacity': ['Consider hypothetical Meterline committed capacity', 'Confirm eligibility of the remaining cost components under the hypothetical offer.'],
}
const modelTechniques = ['model-downgrade', 'intelligent-routing']

/** Convert ledger deltas into an ordered expenditure waterfall. */
export function breakdown(workloadId, baseline, strategy, rows, allocationDetails) {
  const applied = []
  let before = baseline.monthlyCost
  for (const [technique, [name, guidance]] of Object.entries(techniques)) {
    const allocation = modelTechniques.includes(technique)
    const affected = allocation ? rows : rows.filter(r => r.discounts.some(d => d.technique === technique))
    const amount = allocation
      ? (technique === strategy ? before - sum(rows.map(r => r.standardMonthlyCost)) : 0)
      : sum(affected.flatMap(r => r.discounts.filter(d => d.technique === technique).map(d => d.amount)))
    if (amount <= 0) continue
    const after = Math.max(0, before - amount)
    applied.push({
      technique, name, before, after, monthlySavings: amount, annualSavings: amount * 12,
      savingsPercentage: percent(amount, before), affectedWorkloads: [workloadId],
      modelIds: unique([...(allocation ? [baseline.modelId] : []), ...affected.map(r => r.modelId)]),
      status: 'applied', explanation: allocation ? allocationDetails.reasoning.join(' ') : guidance,
      assumptions: unique(allocation ? allocationDetails.assumptions : affected.flatMap(r => r.assumptions)),
      warnings: unique(allocation ? allocationDetails.warnings : affected.flatMap(r => r.warnings)),
    })
    before = after
  }
  reconcile(before, sum(rows.map(r => r.remainingExpenditure)), baseline.monthlyCost)
  return applied
}

export function summary(workloads) {
  const total = key => sum(workloads.map(w => w[key]))
  const currentMonthlyCost = total('currentMonthlyCost')
  const optimizedMonthlyCostBeforeMeterline = total('optimizedMonthlyCostBeforeMeterline')
  const optimizedMonthlyCost = total('optimizedMonthlyCost')
  const monthlySavings = currentMonthlyCost - optimizedMonthlyCost
  const annualSavings = monthlySavings * 12
  const applied = workloads.flatMap(w => w.appliedOptimizations)
  const providerOptimizationSavings = sum(applied.filter(s => s.technique !== 'committed-capacity').map(s => s.monthlySavings))
  const hypotheticalMeterlineSavings = sum(applied.filter(s => s.technique === 'committed-capacity').map(s => s.monthlySavings))
  reconcile(providerOptimizationSavings, currentMonthlyCost - optimizedMonthlyCostBeforeMeterline, currentMonthlyCost)
  reconcile(hypotheticalMeterlineSavings, optimizedMonthlyCostBeforeMeterline - optimizedMonthlyCost, currentMonthlyCost)
  reconcile(total('monthlySavings'), monthlySavings, currentMonthlyCost)
  reconcile(providerOptimizationSavings + hypotheticalMeterlineSavings, monthlySavings, currentMonthlyCost)
  reconcile(currentMonthlyCost * 12, optimizedMonthlyCost * 12 + annualSavings)
  if (optimizedMonthlyCost < 0 || monthlySavings < 0) throw new RangeError('Invalid report totals.')
  return {
    currentMonthlyCost, currentAnnualCost: currentMonthlyCost * 12, optimizedMonthlyCostBeforeMeterline, optimizedMonthlyCost,
    optimizedAnnualCost: optimizedMonthlyCost * 12, monthlySavings, annualSavings, savingsPercentage: percent(monthlySavings, currentMonthlyCost),
    providerOptimizationSavings, hypotheticalMeterlineSavings, workloadCount: workloads.length,
  }
}

export function recommendations(workloads) {
  const groups = new Map()
  function add(step, included) {
    const key = step.technique + included
    const steps = groups.get(key) ?? []
    steps.push({ ...step, included })
    groups.set(key, steps)
  }
  for (const w of workloads) {
    for (const step of w.appliedOptimizations) add(step, true)
    for (const strategy of w.alternativeStrategies) {
      if (strategy.status !== 'available-unselected') continue
      const migration = strategy.appliedOptimizations.find(step => step.technique === strategy.strategy)
      if (migration) add(migration, false)
    }
  }
  const ranked = [...groups.values()].map(steps => {
    const { technique, included } = steps[0]
    const [title, guidance] = techniques[technique]
    const monthlySavings = sum(steps.map(s => s.monthlySavings))
    const migration = modelTechniques.includes(technique)
    return {
      technique, title, includedInSelectedPlan: included, monthlySavings, annualSavings: monthlySavings * 12,
      explanation: unique(steps.map(s => s.explanation)).join(' '),
      affectedWorkloads: unique(steps.flatMap(s => s.affectedWorkloads)), modelIds: unique(steps.flatMap(s => s.modelIds)),
      implementationConsiderations: [guidance],
      qualityImplications: migration ? 'Benchmark the proposed allocation on actual requests.' : 'The model allocation is preserved for this pricing step.',
      mutuallyExclusiveWith: migration ? modelTechniques.filter(t => t !== technique) : [],
      assumptions: unique(steps.flatMap(s => s.assumptions)),
      limitations: unique([...steps.flatMap(s => s.warnings), ...(included ? [] : ['Alternative allocation on the same workload. Its model-only savings cannot be added to the selected plan.'])]),
    }
  })
  return ranked.sort((a, b) => b.monthlySavings - a.monthlySavings || Number(b.includedInSelectedPlan) - Number(a.includedInSelectedPlan)
    || a.technique.localeCompare(b.technique, 'en')).slice(0, 3)
}
