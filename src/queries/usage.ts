import { keepPreviousData, queryOptions } from "@tanstack/react-query"

import type { UsageLogFilters } from "@/api/schemas/usage"
import {
  getMonthlyRanking,
  getOwnDailyTokens,
  getOwnHourlyUsage,
  getOwnLongRangeTotals,
  getOwnTokenTrend,
  getOwnUsageStat,
  listOwnLogs,
  sumOwnLogs,
  type TrendUnit,
} from "@/api/usage"
import type { DateRange } from "@/utils/date"

/** Requested page size; the server's `page_size` in each response wins. */
export const LOGS_PAGE_SIZE = 10

const USAGE = ["usage"] as const

export const usageQueries = {
  all: () => USAGE,
  /** One page of call details. */
  logs: (filters: UsageLogFilters) =>
    queryOptions({
      queryKey: [...USAGE, "logs", filters] as const,
      queryFn: ({ signal }) => listOwnLogs(filters, signal),
      placeholderData: keepPreviousData,
    }),
  stat: (filters: UsageLogFilters) =>
    queryOptions({
      queryKey: [...USAGE, "stat", filters] as const,
      queryFn: ({ signal }) => getOwnUsageStat(filters, signal),
      placeholderData: keepPreviousData,
    }),
  /**
   * Token and request totals computed from the period's call details. Pages
   * through every record, so it is never prefetched speculatively.
   */
  totals: (filters: UsageLogFilters) =>
    queryOptions({
      queryKey: [...USAGE, "totals", filters] as const,
      queryFn: ({ signal }) => sumOwnLogs(filters, signal),
      placeholderData: keepPreviousData,
    }),
  /** Input/output/cache tokens per hour or day; also a full scan, never prefetched. */
  trend: (range: DateRange, unit: TrendUnit) =>
    queryOptions({
      queryKey: [...USAGE, "trend", range, unit] as const,
      queryFn: ({ signal }) => getOwnTokenTrend(range, unit, signal),
      placeholderData: keepPreviousData,
    }),
  /**
   * Requests, spend and tokens of one range, in total and per hour (the
   * dashboard's "today" figures and their sparklines): one request.
   */
  hourly: (range: DateRange) =>
    queryOptions({
      queryKey: [...USAGE, "hourly", range] as const,
      queryFn: ({ signal }) => getOwnHourlyUsage(range, signal),
      placeholderData: keepPreviousData,
    }),
  /** Totals of a range longer than the site's limit (this month's spend). */
  longRangeTotals: (range: DateRange, maxRangeDays: number | undefined) =>
    queryOptions({
      queryKey: [...USAGE, "long-range-totals", range, maxRangeDays] as const,
      queryFn: ({ signal }) =>
        getOwnLongRangeTotals(range, maxRangeDays, signal),
      placeholderData: keepPreviousData,
    }),
  /**
   * Tokens per local day since `startTimestamp` (the activity heatmap). The
   * site's range limit sets the request windows, so wait for the status.
   */
  dailyTokens: (startTimestamp: number, maxRangeDays: number | undefined) =>
    queryOptions({
      queryKey: [
        ...USAGE,
        "daily-tokens",
        startTimestamp,
        maxRangeDays,
      ] as const,
      queryFn: ({ signal }) =>
        getOwnDailyTokens(startTimestamp, maxRangeDays, signal),
      staleTime: 10 * 60_000,
    }),
  /** This month's top spenders across the site. */
  monthlyRanking: () =>
    queryOptions({
      queryKey: [...USAGE, "monthly-ranking"] as const,
      queryFn: ({ signal }) => getMonthlyRanking(signal),
      staleTime: 60_000,
    }),
}
