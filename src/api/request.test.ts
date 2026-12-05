import { describe, expect, it, vi } from "vitest"

import type { AuthBroadcast, AuthEvent, AuthLock } from "./auth-sync"
import { ApiError } from "./errors"
import { ApiClient } from "./request"

/**
 * A fake backend behind one cookie jar, as seen by several tabs of the same
 * browser: the refresh cookie is shared, access tokens are per tab.
 */
function createServer() {
  let nextSid = 1
  let nextToken = 1
  const now = () => Math.floor(Date.now() / 1000)
  const server = {
    cookie: null as { userId: number; sid: string } | null,
    tokens: new Set<string>(),
    /** Lifetime of new access tokens; under 20 s the client refreshes before every call. */
    ttl: 3600,
    refreshes: 0,
    refreshesInFlight: 0,
    maxRefreshesInFlight: 0,
    /** Refuse the next refresh even though the cookie is valid. */
    refuseNextRefresh: false,
    issue(userId: number, sid: string) {
      const token = `jwt-${nextToken++}`
      server.tokens.add(token)
      return {
        access_token: token,
        token_type: "Bearer",
        access_expires_at: now() + server.ttl,
        user: { id: userId, username: `user${userId}` },
        session: { sid },
      }
    },
    /** A security change: every access token dies, the session lives on. */
    rotate() {
      server.tokens.clear()
      return server.issue(server.cookie!.userId, server.cookie!.sid)
    },
    /** One tab's network access: same server, own request log. */
    tab(log: string[] = []) {
      return async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://console.test")
        const method = init?.method ?? "GET"
        const headers = (init?.headers ?? {}) as Record<string, string>
        log.push(`${method} ${url.pathname}`)
        await new Promise((resolve) => setTimeout(resolve, 2))
        const ok = (data: unknown) => json({ success: true, data })
        const unauthorized = () =>
          json({ success: false, message: "unauthorized" }, 401)

        switch (`${method} ${url.pathname}`) {
          case "GET /api/user/login/encryption-key":
            return ok({ enabled: false })
          case "POST /api/user/login": {
            const { username } = JSON.parse(String(init?.body))
            const userId = Number(String(username).replace(/\D/g, "")) || 1
            server.cookie = { userId, sid: `s${nextSid++}` }
            return ok(server.issue(userId, server.cookie.sid))
          }
          case "POST /api/user/auth/refresh": {
            server.refreshes++
            server.refreshesInFlight++
            server.maxRefreshesInFlight = Math.max(
              server.maxRefreshesInFlight,
              server.refreshesInFlight
            )
            await new Promise((resolve) => setTimeout(resolve, 5))
            server.refreshesInFlight--
            if (server.refuseNextRefresh) {
              server.refuseNextRefresh = false
              return unauthorized()
            }
            if (!server.cookie) return unauthorized()
            return ok(server.issue(server.cookie.userId, server.cookie.sid))
          }
          case "POST /api/user/auth/logout":
            server.cookie = null
            server.tokens.clear()
            return ok(null)
          default: {
            const token = headers.Authorization?.replace(/^Bearer /, "")
            if (!token || !server.tokens.has(token)) return unauthorized()
            return ok({ path: url.pathname })
          }
        }
      }
    },
  }
  return server
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

/** BroadcastChannel stand-in: delivers to every other member, asynchronously. */
function createHub() {
  const members = new Set<(data: unknown) => void>()
  return {
    post(data: unknown) {
      for (const member of members) queueMicrotask(() => member(data))
    },
    join(): AuthBroadcast {
      let own: ((data: unknown) => void) | null = null
      return {
        post: (event: AuthEvent) => {
          for (const member of members) {
            if (member !== own) queueMicrotask(() => member(structuredClone(event)))
          }
        },
        listen: (listener) => {
          own = listener
          members.add(listener)
        },
      }
    },
  }
}

/** navigator.locks stand-in: one lock shared by every tab. */
function createLock(): AuthLock {
  let tail: Promise<unknown> = Promise.resolve()
  return {
    run<T>(operation: () => Promise<T>) {
      const result = tail.then(operation, operation)
      tail = result.catch(() => undefined)
      return result
    },
  }
}

function createTabs(count: number, { lock = true } = {}) {
  const server = createServer()
  const hub = createHub()
  const shared = lock ? createLock() : null
  const tabs = Array.from({ length: count }, () => {
    const log: string[] = []
    const client = new ApiClient({
      fetcher: server.tab(log),
      broadcast: hub.join(),
      lock: shared,
    })
    return { client, log }
  })
  return { server, hub, tabs }
}

const signIn = (client: ApiClient, username = "user1") =>
  client.login({ username, password: "secret" })

describe("ApiClient refresh", () => {
  it("shares one refresh among concurrent calls with an expiring token", async () => {
    const { server, tabs } = createTabs(1)
    const [{ client }] = tabs
    server.ttl = 5
    await signIn(client)
    server.ttl = 3600

    const results = await Promise.all([
      client.request("/api/a"),
      client.request("/api/b"),
      client.request("/api/c"),
    ])

    expect(results).toHaveLength(3)
    expect(server.refreshes).toBe(1)
  })

  it("replays a GET once after a 401, but never a write", async () => {
    const { server, tabs } = createTabs(1)
    const [{ client, log }] = tabs
    await signIn(client)

    server.tokens.clear()
    await expect(client.request("/api/data")).resolves.toEqual({
      path: "/api/data",
    })
    expect(log.slice(-3)).toEqual([
      "GET /api/data",
      "POST /api/user/auth/refresh",
      "GET /api/data",
    ])

    server.tokens.clear()
    const write = client.request("/api/data", { method: "POST", body: {} })
    await expect(write).rejects.toMatchObject({ code: "AUTH_RETRY_REQUIRED" })
    expect(log.filter((line) => line === "POST /api/data")).toHaveLength(1)
  })

  it("never lets two tabs refresh at the same time", async () => {
    const { server, tabs } = createTabs(3)
    await signIn(tabs[0]!.client)
    await Promise.all(tabs.map(({ client }) => client.refresh()))
    expect(server.refreshes).toBe(3)
    expect(server.maxRefreshesInFlight).toBe(1)
  })

  it("overlaps refreshes without the lock (what the lock prevents)", async () => {
    const { server, tabs } = createTabs(3, { lock: false })
    await signIn(tabs[0]!.client)
    await Promise.all(tabs.map(({ client }) => client.refresh()))
    expect(server.maxRefreshesInFlight).toBeGreaterThan(1)
  })
})

describe("ApiClient cross-tab sync", () => {
  async function twoSignedInTabs() {
    const setup = createTabs(2)
    const [a, b] = setup.tabs as [
      (typeof setup.tabs)[0],
      (typeof setup.tabs)[0],
    ]
    await signIn(a.client)
    await vi.waitFor(() =>
      expect(b.client.getSnapshot().status).toBe("authenticated")
    )
    return { ...setup, a, b }
  }

  it("signs the other tabs in when one tab logs in", async () => {
    const { a, b } = await twoSignedInTabs()
    expect(b.client.getSnapshot().user?.id).toBe(a.client.getSnapshot().user?.id)
    expect(b.log).toContain("POST /api/user/auth/refresh")
  })

  it("signs the other tabs out at once on logout, without a request", async () => {
    const { a, b } = await twoSignedInTabs()
    const before = b.log.length

    await a.client.logout()

    await vi.waitFor(() =>
      expect(b.client.getSnapshot().status).toBe("anonymous")
    )
    expect(b.log.length).toBe(before)
    await expect(b.client.request("/api/data")).rejects.toMatchObject({
      code: "AUTH_REQUIRED",
    })
  })

  it("switches the other tabs when a different account signs in", async () => {
    const { a, b } = await twoSignedInTabs()
    const changes = vi.fn()
    b.client.onIdentityChange(changes)

    await signIn(a.client, "user2")

    await vi.waitFor(() => expect(b.client.getSnapshot().user?.id).toBe(2))
    expect(changes).toHaveBeenCalled()
  })

  it("refreshes before the next call after another tab rotated the credentials", async () => {
    const { server, a, b } = await twoSignedInTabs()

    // e.g. a password change in tab A: every old access token dies.
    await a.client.applyRotation(server.rotate())
    await new Promise((resolve) => setTimeout(resolve, 0))
    b.log.length = 0

    await expect(b.client.request("/api/data")).resolves.toBeTruthy()
    // B refreshed first instead of failing with a 401 and replaying.
    expect(b.log).toEqual(["POST /api/user/auth/refresh", "GET /api/data"])
  })

  it("checks a refused refresh from another tab instead of trusting it", async () => {
    const { server, a, b } = await twoSignedInTabs()

    server.refuseNextRefresh = true
    await expect(a.client.refresh()).rejects.toBeInstanceOf(ApiError)
    expect(a.client.getSnapshot().status).toBe("anonymous")

    // The cookie is still valid, so B's own refresh keeps it signed in.
    await vi.waitFor(() =>
      expect(b.log.filter((line) => line.includes("refresh")).length).toBe(2)
    )
    await vi.waitFor(() =>
      expect(b.client.getSnapshot().status).toBe("authenticated")
    )
  })

  it("follows a refused refresh when the session is really gone", async () => {
    const { server, a, b } = await twoSignedInTabs()

    server.cookie = null
    await expect(a.client.refresh()).rejects.toBeInstanceOf(ApiError)

    await vi.waitFor(() =>
      expect(b.client.getSnapshot().status).toBe("anonymous")
    )
  })

  it("ignores malformed messages", async () => {
    const { hub, b } = await twoSignedInTabs()
    const before = b.log.length

    hub.post({ type: "signed-out", reason: "because" })
    hub.post({ type: "session", userId: "1", sid: "" })
    hub.post("signed-out")
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(b.client.getSnapshot().status).toBe("authenticated")
    expect(b.log.length).toBe(before)
  })
})
