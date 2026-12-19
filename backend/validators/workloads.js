import { z } from 'zod'

export const taskTypes = ['Chat', 'Classification / Extraction', 'Summarization', 'Code Generation', 'RAG / Q&A', 'Agentic / Multi-step']
export const qualityRequirements = ['Must stay frontier', 'Good enough is fine', 'Cheapest that works']
export const maxWorkloads = 100

const count = z.number().int('Enter a whole number.').nonnegative('Enter zero or more.')
const average = z.number().min(0, 'Enter zero or more.').max(Number.MAX_SAFE_INTEGER)
const percent = z.number().min(0, 'Use a percentage from 0 to 100.').max(100, 'Use a percentage from 0 to 100.')

export const workloadSchema = z.strictObject({
  name: z.string().trim().min(1, 'Enter a workload name.').max(100),
  provider: z.string().min(1, 'Select a provider.'),
  modelId: z.string().min(1, 'Select a model.'),
  monthlyRequests: count,
  averageInputTokens: average,
  averageOutputTokens: average,
  taskType: z.enum(taskTypes),
  qualityRequirement: z.enum(qualityRequirements),
  repeatedPrefixPercent: percent,
  batchCompatiblePercent: percent,
})
export const workloadsSchema = z.array(workloadSchema).min(1, 'Add at least one workload.').max(maxWorkloads)
