import { z } from 'zod'
import { taskTypes } from './workloads.js'

const evidence = z.strictObject({
  source: z.string().min(1), url: z.url({ protocol: /^https$/ }),
  benchmark: z.string().min(1), modelVersion: z.string().min(1),
  verifiedOn: z.iso.date(), result: z.string().min(1),
})

export const assessmentSchema = z.strictObject({
  tier: z.enum(['Frontier', 'Mid-tier', 'Small']).nullable(),
  confidence: z.enum(['low', 'medium', 'high']),
  evidence: z.array(evidence).min(1),
  reasoning: z.string().min(1),
})

const qualitySchema = z.array(z.strictObject({
  modelId: z.string().min(1), toolUse: z.boolean().nullable(),
  outputLimit: z.int().positive().optional(),
  outputLimitSource: z.url({ protocol: /^https$/ }).optional(),
  taskQuality: z.record(z.enum(taskTypes), assessmentSchema.nullable()),
}))

/** Require exactly one quality profile for every catalog ID. */
export function validateQualityDataset(snapshot, catalog) {
  const rows = qualitySchema.parse(snapshot)
  const remaining = new Set(catalog.map(model => model.id))
  for (const row of rows) {
    if (!remaining.delete(row.modelId)) throw new Error('Unexpected or duplicate quality profile: ' + row.modelId)
    if (row.outputLimit && !row.outputLimitSource) throw new Error('Missing output limit source: ' + row.modelId)
  }
  if (remaining.size) throw new Error('Missing quality profiles: ' + [...remaining].join(', '))
  return rows
}
