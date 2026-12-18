import express from 'express'
import cors from 'cors'
import { api } from './routes/api.js'
import { handleError } from './middleware/errors.js'

export const app = express()
const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(s => s.trim())
app.disable('x-powered-by')
app.use(cors({ origin: origins, methods: ['GET', 'POST'] }))
app.use(express.json({ limit: '256kb', strict: false }))
app.use('/api', api)
app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Unknown API route.' } }))
app.use(handleError)
