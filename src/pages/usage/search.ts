import type { UsageLogFilters } from "@/api/schemas/usage"
import { searchField } from "@/hooks/use-search-state"
import { LOGS_PAGE_SIZE } from "@/queries/usage"
import type { DateRange } from "@/utils/date"
import {
  timeRangeFromParam,
  timeRangeToParam,
  type TimeRange,
} from "@/utils/time-range"

/**
 * The usage page's URL state. Kept apart from the page component so the
 * sidebar's route prefetch (pages/prefetch.ts) builds the very same query
 * keys without loading the page chunk.
 */
export const DEFAULT_RANGE: TimeRange = { kind: "preset", preset: "7d" }

export const PAGE_SIZES = [10, 20, 50, 100] as const

/** Consumption logs: the successful calls (failures are error logs, type 5). */
const SUCCESS_LOG_TYPE = 2

export const USAGE_SEARCH = {
  /** A preset ("7d") or "YYYY-MM-DD~YYYY-MM-DD". */
  range: searchField.custom(timeRangeFromParam, timeRangeToParam, DEFAULT_RANGE),
  model: searchField.text(),
  /** API key name. */
  key: searchField.text(),
  view: searchField.oneOf(["success", "failed"], "success"),
  page: searchField.int(1),
  size: searchField.intOneOf(PAGE_SIZES, LOGS_PAGE_SIZE),
  /** ID of the record whose detail sheet is open. */
  log: searchField.int(null),
}

/** Filters behind the figures (always successes) for a period and the text filters. */
export function usageFilters(
  search: { model: string; key: string },
  bounds: DateRange
): UsageLogFilters {
  return {
    ...bounds,
    type: SUCCESS_LOG_TYPE,
    ...(search.model ? { model_name: search.model } : {}),
    ...(search.key ? { token_name: search.key } : {}),
  }
}
