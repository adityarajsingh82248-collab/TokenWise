import { z } from 'zod'

const label = z.string().trim().min(1)
const price = z.number().nonnegative()
const rate = price.nullable()
const tokens = z.int().positive()
const conditions = z.array(label)
const standardPrices = { inputPricePerMillion: rate, outputPricePerMillion: rate }

const caching = z.strictObject({
  supported: z.boolean().nullable(),
  readPricePerMillion: rate,
  writeRates: z.array(z.strictObject({ ttlMinutes: tokens, pricePerMillion: price })),
  writeSurchargePerMillion: rate,
  minimumTokens: tokens.nullable(),
  conditions,
}).superRefine((cache, ctx) => {
  if (cache.supported === true && cache.readPricePerMillion === null) {
    ctx.addIssue({ code: 'custom', path: ['readPricePerMillion'], message: 'Verified cache reads need a price.' })
  }
  if (cache.supported !== true && (cache.readPricePerMillion !== null || cache.writeRates.length || cache.writeSurchargePerMillion !== null)) {
    ctx.addIssue({ code: 'custom', message: 'Unverified cache support cannot carry usable rates.' })
  }
  if (new Set(cache.writeRates.map(item => item.ttlMinutes)).size !== cache.writeRates.length) {
    ctx.addIssue({ code: 'custom', path: ['writeRates'], message: 'Duplicate cache write duration.' })
  }
})

const batch = z.strictObject({
  supported: z.boolean().nullable(),
  ...standardPrices,
  combinesWithCaching: z.boolean().nullable(),
  cachedInputPricePerMillion: rate,
  conditions,
}).superRefine((value, ctx) => {
  const prices = [value.inputPricePerMillion, value.outputPricePerMillion]
  if (value.supported === true ? prices.includes(null) : prices.some(p => p !== null)) {
    ctx.addIssue({ code: 'custom', message: 'Batch support must agree with both batch prices.' })
  }
  if (value.cachedInputPricePerMillion !== null && value.combinesWithCaching !== true) {
    ctx.addIssue({ code: 'custom', message: 'Combined batch/cache prices require verified stacking.' })
  }
})

const priceBand = { ...standardPrices, caching, batch }
const model = z.strictObject({
  id: label, provider: label, name: label, tier: label, currency: z.literal('USD'),
  ...priceBand,
  pricingRules: z.array(z.strictObject({ aboveInputTokens: tokens, ...priceBand })),
  contextWindow: z.strictObject({
    published: label, combinedTokens: tokens.nullable(), maxInputTokens: tokens.nullable(), maxOutputTokens: tokens.nullable(),
  }).nullable(),
  offPeak: z.strictObject({ ...standardPrices, cacheReadPricePerMillion: rate, conditions }).optional(),
  rateNote: label.optional(),
  sources: z.array(z.url({ protocol: /^https$/ })).min(1),
  lastVerified: z.iso.date().nullable(),
}).superRefine((value, ctx) => {
  for (const [index, band] of [value, ...value.pricingRules].entries()) {
    if (index > 1 && band.aboveInputTokens <= value.pricingRules[index - 2].aboveInputTokens) {
      ctx.addIssue({ code: 'custom', path: ['pricingRules', index - 1], message: 'Thresholds must strictly increase.' })
    }
    if (band.batch.combinesWithCaching === true && (band.caching.supported !== true || band.batch.supported !== true)) {
      ctx.addIssue({ code: 'custom', message: 'Stacking requires verified batch and cache support.' })
    }
    if (value.lastVerified === null && (band.inputPricePerMillion !== null || band.outputPricePerMillion !== null || band.batch.supported || band.caching.supported)) {
      ctx.addIssue({ code: 'custom', path: ['lastVerified'], message: 'Priced models need a verification date.' })
    }
  }
})

export const catalogSchema = z.array(model).min(1).superRefine((models, ctx) => {
  const seen = new Set()
  models.forEach(({ id }, index) => {
    if (seen.has(id)) ctx.addIssue({ code: 'custom', path: [index, 'id'], message: 'Duplicate model ID: ' + id })
    seen.add(id)
  })
})
