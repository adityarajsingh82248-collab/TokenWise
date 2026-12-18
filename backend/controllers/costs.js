import snapshot from '../data/models.json' with { type: 'json' }
import { catalogSchema } from '../validators/catalog.js'
import { calculateCosts } from '../services/costEngine.js'
import { workloadsSchema, qualityRequirements, taskTypes, maxWorkloads } from '../validators/workloads.js'

const models = catalogSchema.parse(snapshot)

export function listModels(_req, res) {
  res.json({ currency: 'USD', unit: 'million tokens', providers: [...new Set(models.map(model => model.provider))], models, taskTypes, qualityRequirements, maxWorkloads })
}

export function calculate(req, res) {
  if (!req.is('application/json')) {
    return res.status(415).json({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Send the workloads as application/json.' } })
  }
  res.json(calculateCosts(workloadsSchema.parse(req.body), models))
}
