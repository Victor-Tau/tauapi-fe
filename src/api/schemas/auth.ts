import { z } from 'zod'
import { integer } from './common'
import { selfSchema } from './user'

/** `GET /api/user/login/encryption-key`. */
export const encryptionSchema = z.object({
  enabled: z.boolean(),
  kid: z.string().optional(),
  public_key: z.string().optional(),
})

export type LoginEncryptionInfo = z.infer<typeof encryptionSchema>

/** Login / refresh response. Only the ApiClient ever holds it. */
export const authBundleSchema = z.object({
  access_token: z
    .string()
    .min(1)
    .refine((token) => !token.startsWith('sk-')),
  token_type: z.string().refine((type) => type.toLowerCase() === 'bearer'),
  access_expires_at: integer.positive(),
  user: selfSchema,
  session: z.object({ sid: z.string().min(1) }),
})

export type AuthBundle = z.infer<typeof authBundleSchema>

/** Access credentials re-issued for the current session after a security change. */
export const rotationSchema = authBundleSchema.omit({ user: true })

/** Password login form input (request side; not validated by a response schema). */
export interface LoginInput {
  username: string
  password: string
  turnstileToken?: string
}
