/** A period in Unix seconds, in the shape the log endpoints take as query parameters. */
export interface DateRange {
  start_timestamp: number
  end_timestamp: number
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Whole local days `start`–`end` (YYYY-MM-DD), the end clamped to `now`; null when invalid. */
export function localDateBounds(start: string, end: string, now = new Date()): DateRange | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null
  const startDate = new Date(`${start}T00:00:00`)
  const endDate = new Date(`${end}T23:59:59`)
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())) return null
  if (localDateKey(startDate) !== start || localDateKey(endDate) !== end) return null
  if (startDate.getTime() > endDate.getTime()) return null
  const startTimestamp = Math.floor(startDate.getTime() / 1000)
  const endTimestamp = Math.min(Math.floor(endDate.getTime() / 1000), Math.floor(now.getTime() / 1000))
  if (startTimestamp > endTimestamp) return null
  return { start_timestamp: startTimestamp, end_timestamp: endTimestamp }
}

/** Calendar days in the browser's local timezone, converted to Unix seconds. */
export function getDateRange(days: number, now = new Date()): DateRange {
  if (!Number.isInteger(days) || days < 1 || days > 366) throw new Error('日期范围无效')
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - days + 1)
  return { start_timestamp: Math.floor(start.getTime() / 1000), end_timestamp: Math.floor(now.getTime() / 1000) }
}
