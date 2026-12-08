import { z } from 'zod'
import { integer, nonnegative, number } from './common'

/** An entry of the admin console's announcement list (`/api/status`). */
export const announcementSchema = z.object({
  id: z.union([number, z.string()]).optional(),
  /** Markdown in the upstream console; shown here as plain text. */
  content: z.string(),
  /** ISO date string. */
  publishDate: z.string().optional(),
  /** default | ongoing | success | warning | error */
  type: z.string().optional(),
  extra: z.string().optional(),
})

export type Announcement = z.infer<typeof announcementSchema>

/** One VIP tier as published in `/api/status`. */
export const statusVipTierSchema = z.object({
  level: nonnegative,
  key: z.string().min(1),
  name: z.string(),
  min_amount: number.nonnegative(),
  /** `TopupGroupRatio` of the tier: paid = amount × price × ratio. */
  topup_ratio: number.positive(),
})

export type StatusVipTier = z.infer<typeof statusVipTierSchema>

/** `GET /api/status`: public site configuration, shared by every page. */
export const statusSchema = z.object({
  version: z.string().optional(),
  system_name: z.string().optional(),
  quota_per_unit: number.positive().optional(),
  quota_display_type: z.string().optional(),
  display_in_currency: z.boolean().optional(),
  usd_exchange_rate: number.optional(),
  custom_currency_exchange_rate: number.optional(),
  custom_currency_symbol: z.string().optional(),
  /**
   * Stripe price per top-up unit, in `stripe_currency`.
   * A bad value only hides the Stripe rate hint on the wallet page.
   */
  stripe_unit_price: number.positive().optional().catch(undefined),
  /** Currency Stripe charges in (e.g. "HKD"); empty when the price is unavailable. */
  stripe_currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional()
    .catch(undefined),
  password_login_enabled: z.boolean().optional(),
  password_login_encryption_enabled: z.boolean().optional(),
  turnstile_check: z.boolean().optional(),
  turnstile_site_key: z.string().trim().optional().catch(undefined),
  register_enabled: z.boolean().optional(),
  password_register_enabled: z.boolean().optional(),
  email_verification: z.boolean().optional(),
  log_max_range_days: number.optional(),
  enable_data_export: z.boolean().optional(),
  data_export_default_time: z.string().optional(),
  announcements_enabled: z.boolean().optional(),
  /**
   * Admin-authored content: one malformed entry is dropped, and a malformed
   * list never breaks the status the whole app depends on.
   */
  announcements: z
    .array(z.unknown())
    .nullable()
    .optional()
    .transform((items) =>
      (items ?? []).flatMap((item) => {
        const parsed = announcementSchema.safeParse(item)
        return parsed.success && parsed.data.content.trim() ? [parsed.data] : []
      })
    )
    .catch([]),
  /** Malformed tiers fall back to the built-in table (domain/vip.ts). */
  vip_tiers: z.array(statusVipTierSchema).optional().catch(undefined),
  growth_window_days: integer.positive().optional().catch(undefined),
})

export type SiteStatus = z.infer<typeof statusSchema>

/** `GET /api/notice`: Markdown body of the global notice; "" when none is set. */
export const noticeSchema = z.string()
