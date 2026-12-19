import { Router } from 'express'
import { calculate, listModels } from '../controllers/costs.js'
import { optimize } from '../controllers/optimization.js'

export const api = Router()
api.get('/health', (_req, res) => res.json({ status: 'ok', service: 'TokenWise' }))
api.get('/models', listModels)
api.post('/calculate', calculate)
api.post('/optimize', optimize)
