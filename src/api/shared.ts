import { ApiError } from './errors'
import { logFiltersSchema, type UsageLogFilters } from './schemas/usage'

export function queryString(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const value = query.toString()
  return value ? `?${value}` : ''
}

export function validateFilters(filters: UsageLogFilters): UsageLogFilters {
  const result = logFiltersSchema.safeParse(filters)
  if (!result.success) throw new ApiError('筛选条件无效，请检查页码与起止日期。', 400, 'INVALID_FILTER')
  return result.data
}
