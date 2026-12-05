import { z } from 'zod'

/**
 * Cross-tab coordination for the in-memory session.
 *
 * Every tab keeps its own access token in memory, but all tabs share one
 * httpOnly refresh cookie. Two things keep them consistent:
 *
 * - A `BroadcastChannel` tells the other tabs when this tab signed in,
 *   rotated its credentials, signed out, or lost its session, so they do not
 *   keep showing (and using) a session that is gone.
 * - A Web Lock serialises every cookie-mutating auth call (login, refresh,
 *   logout) across tabs, so two tabs never present the same refresh cookie at
 *   once. That matters if the server rotates refresh tokens on use.
 *
 * Messages carry no credentials: only the user ID and session ID, which the
 * receiving tab compares with its own before acting.
 */

const CHANNEL_NAME = 'mltvrs_auth'
const LOCK_NAME = 'mltvrs_auth'

export const authEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('session'),
    userId: z.number().int().positive(),
    sid: z.string().min(1),
  }),
  z.object({
    type: z.literal('signed-out'),
    /** `logout`: revoked on purpose. `expired`: a refresh was refused. */
    reason: z.enum(['logout', 'expired']),
  }),
])

export type AuthEvent = z.infer<typeof authEventSchema>

export interface AuthBroadcast {
  post(event: AuthEvent): void
  /** Receives messages from other tabs only (never this tab's own posts). */
  listen(listener: (data: unknown) => void): void
}

export interface AuthLock {
  run<T>(operation: () => Promise<T>): Promise<T>
}

/** The real channel in a browser tab; null elsewhere (tests, old browsers). */
export function browserBroadcast(): AuthBroadcast | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel !== 'function') return null
  const channel = new BroadcastChannel(CHANNEL_NAME)
  return {
    post: (event) => channel.postMessage(event),
    listen: (listener) => channel.addEventListener('message', (event) => listener(event.data)),
  }
}

/**
 * The real lock in a browser tab. `navigator.locks` only exists in secure
 * contexts (HTTPS or localhost); without it the in-tab queue still applies.
 */
export function browserLock(): AuthLock | null {
  if (typeof window === 'undefined') return null
  const locks = globalThis.navigator?.locks
  if (!locks) return null
  return { run: (operation) => locks.request(LOCK_NAME, operation) }
}
