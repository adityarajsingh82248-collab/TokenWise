/** A missing rate cannot be used as a free token price. */
export function hasStandardRates(rates) {
  return [rates?.inputPricePerMillion, rates?.outputPricePerMillion]
    .every(rate => Number.isFinite(rate) && rate >= 0)
}

/** The threshold is exclusive. One band prices the entire request. */
export function standardBand(model, inputTokens) {
  return model.pricingRules.findLast(rule => inputTokens > rule.aboveInputTokens) ?? model
}

/** Only enforce limits published as exact token counts. */
export function tokenLimitIssue(model, input, output) {
  const window = model.contextWindow
  if (window?.maxInputTokens != null && input > window.maxInputTokens) {
    return ['averageInputTokens', `This model accepts up to ${window.maxInputTokens.toLocaleString('en-US')} input tokens per request.`]
  }
  if (window?.maxOutputTokens != null && output > window.maxOutputTokens) {
    return ['averageOutputTokens', `This model accepts up to ${window.maxOutputTokens.toLocaleString('en-US')} output tokens per request.`]
  }
  if (window?.combinedTokens != null && input + output > window.combinedTokens) {
    return [input > window.combinedTokens ? 'averageInputTokens' : 'averageOutputTokens',
      `Input and output must fit within this model’s ${window.combinedTokens.toLocaleString('en-US')}-token context window.`]
  }
}
