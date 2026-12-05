import { z } from 'zod'
import { integer, number } from './common'

/**
 * "sk-abcd••••wxyz" from the server's masked key ("abcd**********wxyz") or,
 * defensively, from a full key. Anything shorter yields no preview.
 */
function keyPreview(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const key = raw.trim().replace(/^(?:sk-)+/, '')
  const masked = /^([^*]{4})\*+([^*]{4})$/.exec(key)
  if (masked) return `sk-${masked[1]}••••${masked[2]}`
  if (key.length > 8 && !/[\s*•]/.test(key))
    return `sk-${key.slice(0, 4)}••••${key.slice(-4)}`
  return undefined
}

/** A model API key (`/api/token/`). */
export const tokenSchema = z.object({
  id: integer.positive(),
  name: z.string(),
  /**
   * Preview only ("sk-abcd••••wxyz"). Keeps the first and last 4 characters,
   * even if an older deployment returns the complete key, before Query caches it.
   */
  key: z.unknown().optional().transform(keyPreview),
  status: integer,
  created_time: integer.optional(),
  accessed_time: integer.optional(),
  expired_time: integer.optional(),
  remain_quota: number.optional(),
  used_quota: number.optional(),
  unlimited_quota: z.boolean().optional(),
  model_limits_enabled: z.boolean().optional(),
  model_limits: z.string().optional(),
  allow_ips: z.string().nullable().optional(),
  group: z.string().optional(),
  cross_group_retry: z.boolean().optional(),
  allow_user_quota_query: z.boolean().optional(),
  auto_groups: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((groups) => groups ?? undefined),
})

export type ModelApiToken = z.infer<typeof tokenSchema>

/** Create/update payload; checked before it is sent. */
export const keyRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .refine((name) => new TextEncoder().encode(name).length <= 50),
    expired_time: integer.refine((value) => value === -1 || value > 0),
    // Usage keeps decrementing remain_quota on unlimited keys, so it can be
    // negative there; the server only bounds it for limited keys.
    remain_quota: integer,
    unlimited_quota: z.boolean(),
    model_limits_enabled: z.boolean(),
    model_limits: z.string(),
    group: z.string().min(1),
    allow_ips: z.string().nullable().optional(),
    cross_group_retry: z.boolean().optional(),
    allow_user_quota_query: z.boolean().optional(),
    auto_groups: z.array(z.string()).optional(),
  })
  .refine((key) => key.unlimited_quota || key.remain_quota >= 0)

export type CreateKeyRequest = z.input<typeof keyRequestSchema>

export type UpdateKeyRequest = CreateKeyRequest & { id: number }
