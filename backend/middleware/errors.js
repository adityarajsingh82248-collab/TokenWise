import { ZodError } from 'zod'
import { PricingError } from '../services/costEngine.js'

export function handleError(err, _req, res, next) {
  if (res.headersSent) return next(err)
  if (err instanceof ZodError || err instanceof PricingError) {
    const issues = err instanceof ZodError ? err.issues.map(({ path, message }) => ({ path, message })) : [{ path: err.path, message: err.message }]
    return res.status(422).json({ error: { code: 'INVALID_WORKLOAD', message: 'Review your workload details.', issues } })
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'The request contains invalid JSON.' } })
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'The workload request is too large.' } })
  }
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'The server could not complete the request.' } })
}
