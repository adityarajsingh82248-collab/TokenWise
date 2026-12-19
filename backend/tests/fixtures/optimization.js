// Synthetic USD rates and limits, independent of the product snapshot.
export const model = {
  id: 'original', provider: 'Fixture', name: 'Original',
  pricingRules: [], inputPricePerMillion: 5, outputPricePerMillion: 10,
  caching: {
    supported: true, minimumTokens: 100, readPricePerMillion: 0.5, conditions: [],
    writeRates: [{ ttlMinutes: 60, pricePerMillion: 9 }, { ttlMinutes: 5, pricePerMillion: 6 }],
    writeSurchargePerMillion: null,
  },
  batch: { supported: true, inputPricePerMillion: 2, outputPricePerMillion: 7, conditions: [] },
}
export const workload = {
  name: 'Synthetic workload', modelId: model.id, provider: model.provider, monthlyRequests: 100_000,
  averageInputTokens: 2000, averageOutputTokens: 1000, repeatedPrefixPercent: 40, batchCompatiblePercent: 30,
  taskType: 'Chat', qualityRequirement: 'Good enough is fine',
}
