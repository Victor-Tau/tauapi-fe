import { z } from 'zod'
import { integer } from './common'

/** A login session of the current user (`/api/user/sessions`). */
export const loginSessionSchema = z.object({
  sid: z.string().min(1),
  current: z.boolean().optional(),
  login_method: z.string().optional(),
  ip: z.string().optional(),
  user_agent: z.string().optional(),
  /** Unix seconds. */
  created_at: integer.optional(),
  last_active_at: integer.optional(),
  expires_at: integer.optional(),
})

export type LoginSession = z.infer<typeof loginSessionSchema>

/** `GET /api/verify/methods`: which factors the server accepts for a scope. */
export const verificationMethodsSchema = z.object({
  methods: z
    .array(
      z.object({
        method: z.string(),
        available: z.boolean(),
        reason: z.string().optional(),
      })
    )
    .nullable()
    .transform((methods) => methods ?? []),
  password_encryption_enabled: z.boolean().optional(),
})

export type VerificationRequirements = z.infer<typeof verificationMethodsSchema>

export const proofSchema = z.object({ proof_token: z.string().min(1) })

export const passwordChangeSchema = z
  .object({ notification_warning: z.boolean().optional() })
  .passthrough()

export const emailBindingSchema = z.object({
  flow_token: z.string().min(1),
  email: z.string(),
  current_email: z.string().optional(),
  old_email_required: z.boolean().optional(),
  expires_at: z.number().int().optional(),
  resend_at: z.number().int().optional(),
  notification_warning: z.boolean().optional(),
})

export type EmailBinding = z.infer<typeof emailBindingSchema>

export const twoFAStatusSchema = z.object({
  enabled: z.boolean(),
  locked: z.boolean().optional(),
  backup_codes_remaining: z.number().int().nonnegative().optional(),
})

export type TwoFAStatus = z.infer<typeof twoFAStatusSchema>

export const twoFASetupSchema = z.object({
  secret: z.string().min(1),
  qr_code_data: z.string().min(1),
  backup_codes: z
    .array(z.string())
    .nullable()
    .transform((codes) => codes ?? []),
  flow_token: z.string().min(1),
  expires_at: z.number().int().optional(),
})

export type TwoFASetup = z.infer<typeof twoFASetupSchema>

export const backupCodesSchema = z
  .object({ backup_codes: z.array(z.string()).min(1) })
  .passthrough()
