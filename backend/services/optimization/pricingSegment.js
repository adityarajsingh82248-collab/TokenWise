import { z } from 'zod'
import snapshot from '../../data/models.json' with { type: 'json' }
import { catalogSchema } from '../../validators/catalog.js'
import { workloadsSchema } from '../../validators/workloads.js'
import { calculateCosts, PricingError } from '../costEngine.js'
import { standardBand } from '../../../shared/pricing.js'

export const verifiedCatalog = catalogSchema.parse(snapshot)
export const segmentOptions = z.strictObject({
  modelId: z.string().min(1).optional(),
  segmentRequests: z.int().nonnegative().optional(),
})

/** Resolve a standard-priced segment using trusted server data. */
export function priceSegment(workload, options, catalog = verifiedCatalog) {
  const [original] = workloadsSchema.parse([workload])
  const requests = options.segmentRequests ?? original.monthlyRequests
  if (requests > original.monthlyRequests) throw new RangeError('Segment exceeds monthly request count.')
  const modelId = options.modelId ?? original.modelId
  const model = catalog.find(item => item.id === modelId)
  if (!model || (options.modelId === undefined && model.provider !== original.provider)) {
    throw new PricingError(0, 'modelId', 'Select a catalog model for this segment.')
  }
  const selected = { ...original, provider: model.provider, modelId, monthlyRequests: requests }
  const [cost] = calculateCosts([selected], catalog).workloads
  if (!Number.isFinite(cost.annualCost)) throw new RangeError('Segment cost exceeds numeric range.')
  return { selected, model, cost, rates: standardBand(model, selected.averageInputTokens) }
}

export function tokenCost(tokens, pricePerMillion) {
  const cost = tokens * pricePerMillion / 1_000_000
  if (!Number.isFinite(cost)) throw new RangeError('Token cost exceeds numeric range.')
  return cost
}

/** Treat machine-precision differences between equivalent partitions as a tie. */
export function savings(original, optimized) {
  const delta = original - optimized
  return delta > 8 * Number.EPSILON * original ? delta : 0
}
