import { afterEach, describe, expect, it, vi } from "vitest"

import type { AuthBroadcast, AuthEvent } from "@/api/auth-sync"
import { ApiClient } from "@/api/request"

import {
  advanceBar,
  brandFlight,
  createPhaseTracker,
  endLoginProgress,
  isFreshLogin,
  LOGIN_PROGRESS_COVER_MS,
  loginProgressCovered,
  loginProgressRun,
  progressStage,
  startLoginProgress,
  watchLogins,
  type LoginProgressBar,
  type LoginProgressPhase,
} from "./login-progress"

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

/** A fake backend with one refresh cookie, shared by every tab. */
function createServer({ twoFactor = false } = {}) {
  let tokens = 0
  const server = {
    cookie: null as { sid: string } | null,
    bundle(sid: string) {
      return {
        access_token: `jwt-${++tokens}`,
        token_type: "Bearer",
        access_expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 1, username: "user1" },
        session: { sid },
      }
    },
    signIn() {
      server.cookie = { sid: "s1" }
      return json({ success: true, data: server.bundle("s1") })
    },
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input), "http://console.test")
      switch (`${init?.method ?? "GET"} ${pathname}`) {
        case "GET /api/user/login/encryption-key":
          return json({ success: true, data: { enabled: false } })
        case "POST /api/user/login":
          if (!twoFactor) return server.signIn()
          return json({
            success: true,
            data: {
              require_verification: true,
              flow_token: "flow",
              methods: [{ method: "2fa" }],
            },
          })
        case "POST /api/user/login/verify":
          return server.signIn()
        case "POST /api/user/auth/refresh":
          return server.cookie
            ? json({ success: true, data: server.bundle(server.cookie.sid) })
            : json({ success: false, message: "unauthorized" }, 401)
        case "POST /api/user/auth/logout":
          server.cookie = null
          return json({ success: true, data: null })
        default:
          return json({ success: false, message: "not found" }, 404)
      }
    },
  }
  return server
}

/** BroadcastChannel stand-in: delivers to every other tab, asynchronously. */
function createHub() {
  const members = new Set<(data: unknown) => void>()
  return (): AuthBroadcast => {
    let own: ((data: unknown) => void) | null = null
    return {
      post: (event: AuthEvent) => {
        for (const member of members) {
          if (member !== own) queueMicrotask(() => member(event))
        }
      },
      listen: (listener) => {
        own = listener
        members.add(listener)
      },
    }
  }
}

/** A tab that has finished starting up, watched for fresh logins. */
async function openTab(
  server: ReturnType<typeof createServer>,
  broadcast: AuthBroadcast | null = null
) {
  const client = new ApiClient({ fetcher: server.fetch, broadcast, lock: null })
  const stop = watchLogins(client)
  await client.restore()
  return { client, stop }
}

const credentials = { username: "user1", password: "secret" }

describe("when the progress screen shows", () => {
  const stops: Array<() => void> = []
  async function tab(...args: Parameters<typeof openTab>) {
    const opened = await openTab(...args)
    stops.push(opened.stop)
    return opened.client
  }

  afterEach(() => {
    stops.splice(0).forEach((stop) => stop())
    endLoginProgress()
  })

  it("starts when this tab signs in with a password", async () => {
    const client = await tab(createServer())
    expect(client.getSnapshot().status).toBe("anonymous")
    expect(loginProgressRun()).toBe(0)

    await client.login(credentials)
    expect(loginProgressRun()).not.toBe(0)
  })

  it("waits for the second factor, then starts", async () => {
    const client = await tab(createServer({ twoFactor: true }))
    const result = await client.login(credentials)
    expect(result.kind).toBe("challenge")
    expect(loginProgressRun()).toBe(0)

    await client.verifyLogin("flow", "123456")
    expect(loginProgressRun()).not.toBe(0)
  })

  it("stays hidden when startup restores a session", async () => {
    const server = createServer()
    server.cookie = { sid: "s1" }
    const client = await tab(server)
    expect(client.getSnapshot().status).toBe("authenticated")
    expect(loginProgressRun()).toBe(0)
  })

  it("stays hidden in a tab that adopts another tab's login", async () => {
    const server = createServer()
    const join = createHub()
    const other = await tab(server, join())
    // Only the second tab is unwatched here: its own login must not count.
    const active = new ApiClient({
      fetcher: server.fetch,
      broadcast: join(),
      lock: null,
    })
    await active.restore()

    await active.login(credentials)
    await vi.waitFor(() =>
      expect(other.getSnapshot().status).toBe("authenticated")
    )
    expect(loginProgressRun()).toBe(0)
  })

  it("hides when the session ends before the console is reached", async () => {
    const client = await tab(createServer())
    await client.login(credentials)
    expect(loginProgressRun()).not.toBe(0)

    await client.logout()
    expect(loginProgressRun()).toBe(0)
  })

  it("gives every sign-in its own run and ignores a stale one ending", async () => {
    const client = await tab(createServer())
    await client.login(credentials)
    const first = loginProgressRun()
    await client.logout()
    await client.login(credentials)
    const second = loginProgressRun()
    expect(second).not.toBe(first)

    endLoginProgress(first)
    expect(loginProgressRun()).toBe(second)
    endLoginProgress(second)
    expect(loginProgressRun()).toBe(0)
  })

  it("only treats signed-out → authenticated as a fresh login", () => {
    expect(isFreshLogin("anonymous", "authenticated")).toBe(true)
    // The restore failed (offline), then the user signed in anyway.
    expect(isFreshLogin("error", "authenticated")).toBe(true)
    expect(isFreshLogin("loading", "authenticated")).toBe(false)
    expect(isFreshLogin("authenticated", "authenticated")).toBe(false)
    expect(isFreshLogin("anonymous", "loading")).toBe(false)
  })

  it("can be started and ended by hand", () => {
    startLoginProgress()
    expect(loginProgressRun()).not.toBe(0)
    endLoginProgress()
    expect(loginProgressRun()).toBe(0)
  })
})

describe("when the screen has covered the sign-in page", () => {
  afterEach(() => {
    endLoginProgress()
    vi.useRealTimers()
  })

  it("is not covered at once, only after the fade", () => {
    vi.useFakeTimers()
    expect(loginProgressCovered()).toBe(false)
    startLoginProgress()
    expect(loginProgressCovered()).toBe(false)
    vi.advanceTimersByTime(LOGIN_PROGRESS_COVER_MS - 1)
    expect(loginProgressCovered()).toBe(false)
    vi.advanceTimersByTime(1)
    expect(loginProgressCovered()).toBe(true)
  })

  it("starts over with every sign-in", () => {
    vi.useFakeTimers()
    startLoginProgress()
    vi.advanceTimersByTime(LOGIN_PROGRESS_COVER_MS)
    endLoginProgress()
    expect(loginProgressCovered()).toBe(false)

    startLoginProgress()
    expect(loginProgressCovered()).toBe(false)
    vi.advanceTimersByTime(LOGIN_PROGRESS_COVER_MS)
    expect(loginProgressCovered()).toBe(true)
  })

  it("is never reported for a run that ended before the fade did", () => {
    vi.useFakeTimers()
    startLoginProgress()
    vi.advanceTimersByTime(100)
    endLoginProgress()
    vi.advanceTimersByTime(LOGIN_PROGRESS_COVER_MS)
    expect(loginProgressCovered()).toBe(false)

    // A second sign-in right after: the first one's timer must not count.
    startLoginProgress()
    vi.advanceTimersByTime(100)
    startLoginProgress()
    vi.advanceTimersByTime(LOGIN_PROGRESS_COVER_MS - 100)
    expect(loginProgressCovered()).toBe(false)
    vi.advanceTimersByTime(100)
    expect(loginProgressCovered()).toBe(true)
  })
})

describe("what the bar waits for", () => {
  it("waits for the page, then for its requests to stay quiet", () => {
    const phaseAt = createPhaseTracker(0)
    expect(phaseAt(0, false, false)).toBe("route")
    // Idle requests mean nothing while the page is not there yet.
    expect(phaseAt(1000, false, false)).toBe("route")
    expect(phaseAt(1100, true, true)).toBe("data")
    expect(phaseAt(1400, true, false)).toBe("data")
    expect(phaseAt(1549, true, false)).toBe("data")
    expect(phaseAt(1550, true, false)).toBe("done")
  })

  it("starts the quiet period again when a follow-up request begins", () => {
    const phaseAt = createPhaseTracker(0)
    expect(phaseAt(100, true, false)).toBe("data")
    expect(phaseAt(200, true, true)).toBe("data")
    expect(phaseAt(300, true, false)).toBe("data")
    expect(phaseAt(400, true, false)).toBe("data")
    expect(phaseAt(450, true, false)).toBe("done")
  })

  it("stops waiting for slow data 2.5 s after the page arrived", () => {
    const phaseAt = createPhaseTracker(0)
    expect(phaseAt(500, true, true)).toBe("data")
    expect(phaseAt(2999, true, true)).toBe("data")
    expect(phaseAt(3000, true, true)).toBe("done")
  })

  it("never holds the console back longer than 8 s", () => {
    const phaseAt = createPhaseTracker(1000)
    expect(phaseAt(8999, false, true)).toBe("route")
    expect(phaseAt(9000, false, true)).toBe("done")
  })

  it("stays done once it is done", () => {
    const phaseAt = createPhaseTracker(0)
    phaseAt(0, true, false)
    expect(phaseAt(150, true, false)).toBe("done")
    expect(phaseAt(160, true, true)).toBe("done")
    expect(phaseAt(170, false, true)).toBe("done")
  })
})

describe("how the bar moves", () => {
  const FRAME = 1000 / 60

  /** Runs `ms` of 60 fps frames and returns every position on the way. */
  function run(bar: LoginProgressBar, phase: LoginProgressPhase, ms: number) {
    const positions: number[] = []
    for (let elapsed = 0; elapsed < ms; elapsed += FRAME) {
      bar = advanceBar(bar, phase, FRAME)
      positions.push(bar.progress)
    }
    return { bar, positions }
  }

  const rest: LoginProgressBar = { progress: 0, velocity: 0 }

  it("keeps moving while the page loads, but stays under its ceiling", () => {
    const { bar, positions } = run(rest, "route", 60_000)
    expect(positions[30]).toBeGreaterThan(0.1)
    expect(Math.max(...positions)).toBeLessThanOrEqual(0.42)
    expect(bar.progress).toBeGreaterThan(0.41)
    expect(progressStage(bar.progress)).toBe(0)
  })

  it("moves on to 90% while the data loads, and no further", () => {
    const route = run(rest, "route", 300).bar
    const { bar, positions } = run(route, "data", 60_000)
    expect(Math.max(...positions)).toBeLessThanOrEqual(0.9)
    expect(bar.progress).toBeGreaterThan(0.89)
    expect(progressStage(bar.progress)).toBe(1)
  })

  it("finishes within a second of everything being ready", () => {
    const { bar, positions } = run(rest, "done", 1000)
    expect(bar.progress).toBe(1)
    expect(progressStage(bar.progress)).toBe(2)
    // … but not in a blink either: the run is meant to be seen.
    expect(positions[20]).toBeLessThan(0.6)
  })

  it("never goes backwards and never jumps", () => {
    let bar = rest
    let previous = 0
    const phases: LoginProgressPhase[] = ["route", "data", "done"]
    for (const phase of phases) {
      for (const position of run(bar, phase, 400).positions) {
        expect(position).toBeGreaterThanOrEqual(previous)
        expect(position - previous).toBeLessThan(0.03)
        previous = position
      }
      bar = run(bar, phase, 400).bar
    }
  })

  it("survives a long pause between frames (background tab)", () => {
    const bar = advanceBar({ progress: 0.2, velocity: 0.001 }, "route", 5000)
    expect(bar.progress).toBeLessThanOrEqual(0.42)
    expect(advanceBar(bar, "done", 5000).progress).toBe(1)
  })
})

describe("where the brand travels", () => {
  const box = (left: number, top: number, size: number, height = size) => ({
    left,
    top,
    width: size,
    height,
  })

  it("stays put over a brand in the same place (the sign-in page's)", () => {
    expect(brandFlight(box(40, 26, 42), box(40, 26, 42))).toBe(
      "translate(0px, 0px) scale(1)"
    )
  })

  it("glides to the rail's logo without resizing", () => {
    expect(brandFlight(box(40, 26, 42), box(11, 13, 42))).toBe(
      "translate(-29px, -13px) scale(1)"
    )
  })

  it("shrinks into the phone header's compact logo, around the centre", () => {
    // 42px at (16, 16) → 32px at (56, 12): centre (37, 37) → (72, 28).
    expect(brandFlight(box(16, 16, 42), box(56, 12, 32))).toBe(
      "translate(35px, -9px) scale(0.7619)"
    )
  })

  it("moves the name by its centre and keeps its size", () => {
    expect(brandFlight(box(70, 25, 71.5, 24), box(98, 16, 71.5, 24))).toBe(
      "translate(28px, -9px) scale(1)"
    )
  })

  it("does not divide by an empty box", () => {
    expect(brandFlight(box(0, 0, 0), box(10, 10, 32))).toBe(
      "translate(26px, 26px) scale(1)"
    )
  })
})
