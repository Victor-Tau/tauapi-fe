import type { QuotaData } from '@/api/schemas/usage'
import type { DateRange } from '@/utils/date'

/** One local hour of usage (the dashboard's sparklines). */
export interface UsageHour {
  /** Local start of the hour, Unix seconds. */
  start: number
  requests: number
  /** Raw quota; convert with `quotaDisplay`. */
  quota: number
  tokens: number
}

const HOUR_MS = 3_600_000

function hourStart(seconds: number): number {
  const date = new Date(seconds * 1000)
  date.setMinutes(0, 0, 0)
  return date.getTime()
}

/**
 * /api/data/self rows (hourly, one per model) summed per local hour. Every
 * hour from the range's start to its end is present; quiet ones are real
 * zeroes, so a line through them shows when nothing was used.
 */
export function usageByHour(rows: readonly QuotaData[], range: DateRange): UsageHour[] {
  const hours: UsageHour[] = []
  const index = new Map<number, UsageHour>()
  const end = range.end_timestamp * 1000
  for (let at = hourStart(range.start_timestamp); at <= end; at += HOUR_MS) {
    const hour = { start: at / 1000, requests: 0, quota: 0, tokens: 0 }
    hours.push(hour)
    index.set(at, hour)
  }
  for (const row of rows) {
    const hour = index.get(hourStart(row.created_at))
    if (!hour) continue
    hour.requests += row.count
    hour.quota += row.quota
    hour.tokens += row.token_used
  }
  return hours
}
