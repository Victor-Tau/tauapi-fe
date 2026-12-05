import { z } from 'zod'
import { integer, number } from './common'

const strings = z
  .array(z.string())
  .nullable()
  .optional()
  .transform((items) => items ?? [])

/** One entry of `GET /api/pricing` `data`. Prices are not in quota units. */
export const pricingModelSchema = z.object({
  model_name: z.string().min(1),
  description: z.string().optional(),
  icon: z.string().optional(),
  tags: z.string().optional(),
  vendor_id: integer.optional(),
  /** 0 = per token (ratio), 1 = per request (model_price, USD). */
  quota_type: integer,
  model_ratio: number,
  model_price: number,
  completion_ratio: number,
  cache_ratio: number.nullable().optional(),
  create_cache_ratio: number.nullable().optional(),
  enable_groups: strings,
  supported_endpoint_types: strings,
  /** "tiered_expr" uses `billing_expr`; otherwise the legacy ratio fields apply. */
  billing_mode: z.string().optional(),
  billing_expr: z.string().optional(),
})

export type PricingModel = z.infer<typeof pricingModelSchema>

export const pricingVendorSchema = z.object({
  id: integer,
  name: z.string(),
  icon: z.string().optional(),
  description: z.string().optional(),
})

export type PricingVendor = z.infer<typeof pricingVendorSchema>

/** `GET /api/pricing` keeps vendors, group ratios and endpoints beside `data`. */
export const pricingSchema = z
  .object({
    data: z.array(pricingModelSchema).nullable(),
    vendors: z.array(pricingVendorSchema).nullable().optional(),
    group_ratio: z.record(z.string(), number).nullable().optional(),
    usable_group: z.record(z.string(), z.string()).nullable().optional(),
    supported_endpoint: z
      .record(z.string(), z.object({ path: z.string(), method: z.string() }))
      .nullable()
      .optional(),
  })
  .transform((value) => ({
    models: value.data ?? [],
    vendors: value.vendors ?? [],
    /** What this user pays per group (user-group special ratios applied). */
    group_ratio: value.group_ratio ?? {},
    /** Groups the current user may use (values are descriptions, often empty). */
    usable_group: value.usable_group ?? {},
    supported_endpoint: value.supported_endpoint ?? {},
  }))

/** The anonymous catalog: only the groups' own ratios are read from it. */
export const baseRatioSchema = z.object({
  group_ratio: z.record(z.string(), number).nullable().optional(),
})

export type PricingCatalog = z.infer<typeof pricingSchema> & {
  /**
   * The groups' own ratios, before any special ratio for the user's group
   * (from the anonymous catalog). Empty when that could not be read.
   */
  base_group_ratio: Record<string, number>
}

export const modelPerfSummarySchema = z.object({
  model_name: z.string(),
  avg_latency_ms: number,
  /** Percent, 0–100. */
  success_rate: number,
  avg_tps: number,
  recent_success_series: z
    .array(z.object({ ts: integer, success_rate: number }))
    .nullable()
    .optional()
    .transform((items) => items ?? []),
})

export type ModelPerfSummary = z.infer<typeof modelPerfSummarySchema>

/** `GET /api/perf-metrics/summary`. */
export const perfSummarySchema = z.object({
  summary: z
    .object({ avg_latency_ms: number, success_rate: number, avg_tps: number })
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  window_start: integer.optional(),
  window_end: integer.optional(),
  models: z
    .array(modelPerfSummarySchema)
    .nullable()
    .optional()
    .transform((items) => items ?? []),
})

export type PerfMetricsSummary = z.infer<typeof perfSummarySchema>
