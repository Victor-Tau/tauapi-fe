import { queryOptions } from "@tanstack/react-query"

import { getPerfMetricsSummary, getPricing } from "@/api/pricing"

const PRICING = ["pricing"] as const

export const pricingQueries = {
  all: () => PRICING,
  catalog: () =>
    queryOptions({
      queryKey: [...PRICING, "catalog"] as const,
      queryFn: ({ signal }) => getPricing(signal),
      staleTime: 5 * 60_000,
    }),
  /** Per-model success rate, latency and throughput over the last `hours`. */
  perf: (hours = 24) =>
    queryOptions({
      queryKey: [...PRICING, "perf", hours] as const,
      queryFn: ({ signal }) => getPerfMetricsSummary(hours, signal),
      staleTime: 60_000,
    }),
}
