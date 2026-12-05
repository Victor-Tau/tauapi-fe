import { z } from 'zod'
import { integer, nonnegative, number } from './common'

/** `GET /api/user/self/growth`: growth value, effective level and one page of records. */
export const selfGrowthSchema = z.object({
  window_days: integer.positive(),
  /** Growth value (quota / quota_per_unit). */
  amount: number,
  /** Effective level on the account; null for a custom group. */
  level: integer.nullable(),
  next: z.object({ level: nonnegative, min_amount: number }).nullable(),
  records: z.object({
    items: z
      .array(
        z.object({
          id: integer,
          quota: number,
          amount: number,
          /** "topup" | "redemption" | "admin_adjustment" */
          source: z.string(),
          created_at: integer,
        })
      )
      .nullable()
      .transform((items) => items ?? []),
    total: nonnegative,
  }),
})

export type SelfGrowth = z.infer<typeof selfGrowthSchema>

export type GrowthEvent = SelfGrowth['records']['items'][number]

/** `GET /api/user/topup/info`. */
export const topUpInfoSchema = z.object({
  topup_link: z
    .url({ protocol: /^https?$/ })
    .trim()
    .optional()
    .catch(undefined),
  enable_stripe_topup: z.boolean().catch(false),
  stripe_min_topup: z.number().int().nonnegative().catch(0),
  amount_options: z.array(z.number().int().positive()).catch([]),
  /**
   * Small top-up service fee policy, for hints before the quote. Null when
   * Stripe is off, the fee is disabled or the Stripe price is unavailable;
   * the quote stays authoritative.
   */
  stripe_service_fee: z
    .object({
      enabled: z.boolean(),
      amount: z
        .string()
        .regex(/^\d+(\.\d+)?$/)
        .transform(Number),
      currency: z.string().regex(/^[A-Z]{3}$/),
      // In top-up amount units, the same unit as the quote request's `amount`.
      waiver_amount: z.number().int().nonnegative(),
      waiver_inclusive: z.boolean().catch(true),
    })
    .transform((fee) => ({
      ...fee,
      /** Smallest amount that is not charged the fee. */
      waivedFrom: fee.waiver_inclusive
        ? fee.waiver_amount
        : fee.waiver_amount + 1,
    }))
    .nullable()
    .optional()
    .catch(null)
    .transform((fee) => (fee?.enabled && fee.amount > 0 ? fee : null)),
})

export type TopUpInfo = z.infer<typeof topUpInfoSchema>

const stripeMoney = z
  .string()
  .regex(/^\d+(\.\d+)?$/)
  .transform(Number)

/** `POST /api/user/stripe/amount` (whole envelope: the breakdown sits beside `data`). */
export const stripeQuoteSchema = z
  .object({
    data: z
      .string()
      .regex(/^\d+\.\d{2}$/)
      .transform(Number)
      .pipe(z.number().positive()),
    // new-api >= 0.1.19 always sends these; older servers only sent the fee
    // and currency when a fee applied.
    subtotal: stripeMoney.optional(),
    service_fee: stripeMoney.optional(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .transform(({ data, subtotal, service_fee, currency }) => {
    const serviceFee = service_fee ?? 0
    return {
      /** The amount Checkout will charge, service fee included. */
      total: data,
      /** The top-up itself, without the service fee. */
      subtotal: subtotal ?? Math.round((data - serviceFee) * 100) / 100,
      /** Zero when the amount reaches the fee waiver threshold. */
      serviceFee,
      currency: currency ?? 'HKD',
    }
  })

export type StripeQuote = z.infer<typeof stripeQuoteSchema>

/** One row of `GET /api/user/topup/self`. */
export const topUpOrderSchema = z.object({
  id: z.number().int(),
  money: z.number(),
  payment_provider: z.string().optional(),
  payment_method: z.string(),
  create_time: z.number().int(),
  status: z.string(),
})

export type TopUpOrder = z.infer<typeof topUpOrderSchema>
