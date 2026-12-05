import { apiClient } from './request'
import { parseData } from './schemas/common'
import { baseRatioSchema, perfSummarySchema, pricingSchema, type PricingCatalog } from './schemas/pricing'

/**
 * Signed in, the server swaps each group's ratio for the special ratio set
 * for the user's own group (e.g. a student discount), so the catalog only
 * shows the product. The anonymous catalog still carries the groups' own
 * ratios; it is optional — without it prices show as before.
 */
async function getBaseGroupRatios(signal?: AbortSignal): Promise<Record<string, number>> {
  try {
    const data = await apiClient.request('/api/pricing', { signal, envelope: true, auth: false })
    return baseRatioSchema.parse(data).group_ratio ?? {}
  } catch (error) {
    if (signal?.aborted) throw error
    return {}
  }
}

export async function getPricing(signal?: AbortSignal): Promise<PricingCatalog> {
  const [catalog, base] = await Promise.all([
    apiClient.request('/api/pricing', { signal, envelope: true }),
    getBaseGroupRatios(signal),
  ])
  return { ...parseData(pricingSchema, catalog, '模型价格'), base_group_ratio: base }
}

/** Per-model success rate, latency and throughput over the last `hours`. */
export async function getPerfMetricsSummary(hours = 24, signal?: AbortSignal) {
  return parseData(perfSummarySchema, await apiClient.request(`/api/perf-metrics/summary?hours=${hours}`, { signal }), '模型状态')
}
