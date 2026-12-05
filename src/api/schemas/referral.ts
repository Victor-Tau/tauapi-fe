import { z } from 'zod'
import { integer, nonnegative } from './common'

/** `GET /api/user/referral/permissions`. */
export const referralPermissionsSchema = z.object({
  invitation_enabled: z.boolean(),
  rebate_enabled: z.boolean(),
  /** Effective rate in basis points (750 = 7.5%); present when rebates are on. */
  rate_bps: nonnegative.optional(),
})

export type ReferralPermissions = z.infer<typeof referralPermissionsSchema>

export const referralInviteeSchema = z.object({
  id: integer,
  username: z.string(),
  /** Masked by the server; "" when there is none. */
  email: z
    .string()
    .nullable()
    .optional()
    .transform((email) => email ?? ''),
})

export type ReferralInvitee = z.infer<typeof referralInviteeSchema>

/**
 * One referral earning: a fixed invitation reward or a top-up rebate. IDs are
 * unique only within a record type.
 */
export const referralRebateSchema = z.object({
  id: integer,
  // Servers before v0.1.10 only returned top-up rebates.
  record_type: z
    .enum(['invitation_reward', 'topup_rebate'])
    .optional()
    .catch(undefined)
    .transform((type) => type ?? 'topup_rebate'),
  /** Invited user's username; may be "". */
  username: z
    .string()
    .nullable()
    .optional()
    .transform((name) => name ?? ''),
  /** Decimal string in the paid currency, e.g. "7.35". */
  paid_amount: z.union([z.string(), z.number()]).transform(String),
  paid_currency: z.string(),
  rate_bps: nonnegative,
  rebate_quota: z.number().finite(),
  /** Redemption-code top-ups only: the code's face value (wallet quota). */
  redemption_quota: z.number().finite().optional(),
  /** Top-up time, Unix seconds. */
  created_at: integer,
  /** Credit time, Unix seconds; 0 = not credited yet. */
  credited_at: integer,
  /** Cancellation time, Unix seconds; only present (> 0) once the invitation reward was cancelled. */
  cancelled_at: integer
    .nullable()
    .optional()
    .transform((value) => value ?? undefined),
  /** Earliest credit time, Unix seconds. */
  available_at: integer.optional(),
  exchange_rate_pending: z.boolean().optional(),
  /** Seconds until the earliest possible credit; 0 once due (still pending until credited_at > 0). */
  remaining_seconds: z
    .number()
    .finite()
    .optional()
    .transform((value) =>
      value === undefined ? undefined : Math.max(0, value)
    ),
})

export type ReferralRebate = z.infer<typeof referralRebateSchema>

export type ReferralRecordType = ReferralRebate['record_type']
