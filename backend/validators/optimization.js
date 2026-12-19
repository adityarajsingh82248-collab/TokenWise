import { z } from 'zod'
import { workloadSchema, maxWorkloads } from './workloads.js'

function limit(name, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  return z.coerce.number().int().min(1).max(maximum).parse(process.env[name] ?? fallback)
}

export const optimizationLimits = {
  workloads: limit('OPTIMIZE_MAX_WORKLOADS', 25, maxWorkloads),
  monthlyRequests: limit('OPTIMIZE_MAX_REQUESTS', 1e12),
  averageTokens: limit('OPTIMIZE_MAX_TOKENS', 1e7),
}

const row = workloadSchema.extend({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Use a workload ID of 1–64 letters, digits, underscores or hyphens.').optional(),
  monthlyRequests: workloadSchema.shape.monthlyRequests.max(optimizationLimits.monthlyRequests),
  averageInputTokens: workloadSchema.shape.averageInputTokens.max(optimizationLimits.averageTokens),
  averageOutputTokens: workloadSchema.shape.averageOutputTokens.max(optimizationLimits.averageTokens),
})

export const optimizationRequest = z.array(row).min(1, 'Add at least one workload.').max(optimizationLimits.workloads)
  .superRefine((rows, ctx) => {
    const ids = new Set()
    rows.forEach(({ id }, index) => {
      if (id && ids.has(id)) ctx.addIssue({ code: 'custom', path: [index, 'id'], message: 'Each workload ID must be unique.' })
      ids.add(id)
    })
  })
