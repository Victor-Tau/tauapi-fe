import { z } from 'zod'
import { integer, nonnegative, number } from './common'

/** A saved Pebble avatar (`users.setting.pebble`); index meanings live in pebble-avatar.tsx. */
export const pebbleSchema = z.object({
  trait: nonnegative,
  eyes: nonnegative,
  palette: nonnegative,
  blush: z.boolean(),
})

export type PebbleConfig = z.infer<typeof pebbleSchema>

/** `GET /api/user/self`, also embedded in the auth bundle. No management JWT reaches components. */
export const selfSchema = z.object({
  id: integer.positive(),
  username: z.string().min(1),
  display_name: z.string().optional(),
  email: z.string().optional(),
  role: integer.optional(),
  status: integer.optional(),
  group: z.string().optional(),
  quota: number.optional(),
  used_quota: number.optional(),
  request_count: nonnegative.optional(),
  has_password: z.boolean().optional(),
  /** Third-party account IDs; empty when not bound. */
  github_id: z.string().optional(),
  google_id: z.string().optional(),
  linux_do_id: z.string().optional(),
  /** Registration time, Unix seconds. */
  created_at: integer.optional(),
  /** Effective VIP level 0–5; null when an admin-managed custom group (e.g. svip). */
  vip_level: integer.nullable().optional(),
  /**
   * Custom Pebble avatar; null/undefined = the default picked from the user ID.
   * A malformed avatar falls back to the default rather than breaking the profile.
   */
  pebble: pebbleSchema.nullable().optional().catch(null),
  /** The user's own affiliate code; empty until generated. */
  aff_code: z.string().optional().catch(undefined),
  /** Number of users registered with this account's code. */
  aff_count: nonnegative.optional().catch(undefined),
  /** Total registration bonus earned by inviting users (raw quota). */
  aff_history_quota: number.optional().catch(undefined),
})

export type SelfProfile = z.infer<typeof selfSchema>

/** `GET /api/user/self/groups`: group name → description and price ratio. */
export const groupsSchema = z.record(
  z.string(),
  z.object({
    desc: z.string().optional(),
    ratio: z.union([number, z.literal('auto')]).optional(),
  })
)

export type UserGroups = z.infer<typeof groupsSchema>
