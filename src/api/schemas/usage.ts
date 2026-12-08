import { z } from 'zod'
import { parseLogOther } from '@/domain/log-other'
import { integer, nonnegative, number } from './common'

/** One call/billing record of `/api/log/self`. */
export const logSchema = z.object({
  id: integer.nonnegative(),
  created_at: integer.positive(),
  type: integer,
  model_name: z.string().optional(),
  token_name: z.string().optional(),
  quota: number.optional(),
  prompt_tokens: nonnegative.optional(),
  completion_tokens: nonnegative.optional(),
  use_time: number.optional(),
  is_stream: z.boolean().optional(),
  group: z.string().optional(),
  content: z.string().optional(),
  /** Caller IP; only recorded when the user enabled IP logging. */
  ip: z.string().optional(),
  request_id: z.string().optional(),
  /**
   * Structured metadata, see `parseLogOther` (domain/log-other.ts). A JSON
   * string on the wire; malformed or missing metadata becomes `{}`.
   */
  other: z.string().optional().transform(parseLogOther),
})

export type UsageLog = z.infer<typeof logSchema>

/** `GET /api/log/self/stat`. */
export const statSchema = z.object({
  quota: number,
  /** Recent rate: requests/minute. Not a cumulative request count. */
  rpm: number,
  /** Recent rate: tokens/minute. Not a cumulative token count. */
  tpm: number,
})

export type UsageStat = z.infer<typeof statSchema>

/** /api/data/self rows: hourly per-model aggregates. Only the fields used. */
export const quotaDataSchema = z.object({
  created_at: integer.positive(),
  token_used: nonnegative,
  /** Requests in the bucket. */
  count: nonnegative,
  /** Raw quota spent in the bucket. */
  quota: nonnegative,
})

/** Query parameters of the log endpoints, checked before a request is sent. */
export const logFiltersSchema = z
  .object({
    p: z.number().int().positive().optional(),
    page_size: z.number().int().min(1).max(100).optional(),
    type: z.number().int().optional(),
    start_timestamp: z.number().int().positive().optional(),
    end_timestamp: z.number().int().positive().optional(),
    model_name: z.string().trim().max(200).optional(),
    token_name: z.string().trim().max(200).optional(),
    group: z.string().trim().optional(),
  })
  .refine(
    (value) =>
      value.start_timestamp === undefined ||
      value.end_timestamp === undefined ||
      value.start_timestamp <= value.end_timestamp
  )

export type UsageLogFilters = z.input<typeof logFiltersSchema>
