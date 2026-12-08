import { useCallback, useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { ApiError } from "@/api/errors"
import { siteQueries } from "@/queries/site"

/** The visitor closed the human check: not a failure, nothing to report. */
class ChallengeCancelled extends Error {
  constructor() {
    super("Human check cancelled")
    this.name = "ChallengeCancelled"
  }
}

export function isChallengeCancelled(error: unknown): boolean {
  return error instanceof ChallengeCancelled
}

/** One run of the human check; `id` changes with every run. */
export interface TurnstileChallenge {
  id: number
  siteKey: string
  /** False once it is over: the card keeps its content while it leaves. */
  open: boolean
}

/**
 * Cloudflare Turnstile for the signed-out forms, run on demand. Nothing of
 * it loads with the page: `withToken` opens the check (rendered by
 * `AuthTurnstile`) when the visitor submits, and the request goes out with
 * the token it yields.
 */
export function useAuthTurnstile() {
  const site = useQuery({ ...siteQueries.status(), refetchOnMount: "always" })
  const enabled = site.data?.turnstile_check === true
  const siteKey = enabled ? site.data?.turnstile_site_key : undefined
  const [challenge, setChallenge] = useState<TurnstileChallenge | null>(null)
  const waiting = useRef<{
    resolve: (token: string) => void
    reject: (error: unknown) => void
  } | null>(null)

  const settle = useCallback((token?: string) => {
    const current = waiting.current
    waiting.current = null
    if (token) current?.resolve(token)
    else current?.reject(new ChallengeCancelled())
  }, [])

  /** The check passed: the waiting request goes out; the card closes itself. */
  const passChallenge = useCallback((token: string) => settle(token), [settle])

  /** Closes the card; a check still running counts as cancelled. */
  const closeChallenge = useCallback(() => {
    settle()
    setChallenge((current) =>
      current?.open ? { ...current, open: false } : current
    )
  }, [settle])

  // Leaving the page abandons a check in progress.
  useEffect(() => () => settle(), [settle])

  /**
   * Runs `request` with a fresh token (none when the site has the check
   * off). A token authorizes one request, so every call runs its own check.
   * Rejects with a cancellation (`isChallengeCancelled`) if the visitor
   * closes the check.
   */
  async function withToken<T>(request: (value?: string) => Promise<T>) {
    const status = site.data ?? (await site.refetch()).data
    if (!status) throw new ApiError("无法获取站点配置，请重试。")
    let value: string | undefined
    if (status.turnstile_check === true) {
      const key = status.turnstile_site_key
      if (!key) {
        throw new ApiError("站点的人机验证配置不完整，请联系管理员。")
      }
      value = await new Promise<string>((resolve, reject) => {
        settle()
        waiting.current = { resolve, reject }
        setChallenge((current) => ({
          id: (current?.id ?? 0) + 1,
          siteKey: key,
          open: true,
        }))
      })
    }
    try {
      return await request(value)
    } catch (error) {
      if (error instanceof ApiError && error.key?.startsWith("Turnstile ")) {
        void site.refetch()
      }
      throw error
    }
  }

  return {
    site,
    /** The site requires the check but has no key for it. */
    misconfigured: enabled && !siteKey,
    /**
     * False only when the forms cannot work: the site settings failed to
     * load or are incomplete. While they load the forms stay usable; a
     * submit waits for them.
     */
    ready: site.data ? !enabled || !!siteKey : !site.isError,
    challenge,
    passChallenge,
    closeChallenge,
    withToken,
  }
}
