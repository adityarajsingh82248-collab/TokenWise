import { z } from 'zod'

export const DEFAULT_COMMITTED_CAPACITY_DISCOUNT = 0.20

const scenarioSchema = z.strictObject({
  totalMonthlyCost: z.number().nonnegative(),
  eligibleMonthlyCost: z.number().nonnegative(),
  discountRate: z.number().min(0).max(1).default(DEFAULT_COMMITTED_CAPACITY_DISCOUNT),
  compatibility: z.enum(['compatible', 'incompatible', 'unknown']).default('unknown'),
}).refine(scenario => scenario.eligibleMonthlyCost <= scenario.totalMonthlyCost,
  { path: ['eligibleMonthlyCost'], message: 'Eligible expenditure cannot exceed the supplied remaining expenditure.' })

/** Apply the assignment's hypothetical discount to an explicitly compatible pool of remaining USD spend. */
export function committedCapacity(input) {
  const { totalMonthlyCost, eligibleMonthlyCost, discountRate, compatibility } = scenarioSchema.parse(input)
  const discountableCost = compatibility === 'compatible' ? eligibleMonthlyCost : 0
  const monthlySavings = discountableCost * discountRate
  const annualSavings = monthlySavings * 12
  if (!Number.isFinite(annualSavings)) throw new RangeError('Annual savings exceed numeric range.')
  const ineligibleMonthlyCost = totalMonthlyCost - eligibleMonthlyCost
  const optimizedMonthlyCost = totalMonthlyCost - monthlySavings
  const warnings = []
  if (compatibility === 'unknown') warnings.push('Discount compatibility is unknown. The supplied cost pool receives zero discount.')
  if (compatibility === 'incompatible') warnings.push('The supplied cost pool is incompatible with the hypothetical offer.')
  return {
    technique: 'committed-capacity', currency: 'USD', eligible: discountableCost > 0,
    originalMonthlyCost: totalMonthlyCost, eligibleMonthlyCost, discountableCost, ineligibleMonthlyCost,
    optimizedMonthlyCost, discountRate, compatibility, monthlySavings, annualSavings,
    assumptions: [
      `Assignment-defined hypothetical Meterline committed-capacity offer at a discount rate of ${discountRate} (fraction of eligible spend).`,
      'The caller identifies eligible remaining expenditure and its compatibility. Annual savings assume twelve identical months.',
    ],
    warnings,
  }
}
