import { useSyncExternalStore } from "react"

import type { AuthState } from "@/api/request"

/**
 * Post-login progress screen (components/login-progress.tsx): when it shows,
 * how its bar moves and where its brand travels. Nothing here touches the
 * DOM, so all of it is unit-tested.
 */

type AuthStatus = AuthState["status"]

interface AuthSource {
  getSnapshot(): Pick<AuthState, "status">
  subscribe(listener: () => void): () => void
}

/**
 * A sign-in made in this tab is the only change that goes straight from a
 * signed-out state to "authenticated". Restoring the session on startup and
 * adopting a login from another tab both pass through "loading" (ApiClient),
 * and those keep the plain skeleton.
 */
export function isFreshLogin(previous: AuthStatus, next: AuthStatus): boolean {
  return (
    next === "authenticated" &&
    (previous === "anonymous" || previous === "error")
  )
}

// ---- Which run is on screen -------------------------------------------------

/**
 * How long the screen takes to cover the page the sign-in happened on: the
 * backdrop's fade (login-progress-cover in styles/login-progress.css) and a
 * frame to spare.
 */
export const LOGIN_PROGRESS_COVER_MS = 320

let run = 0
let lastRun = 0
let covered = false
let coverTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function setState(nextRun: number, nextCovered: boolean): void {
  if (nextRun === run && nextCovered === covered) return
  run = nextRun
  covered = nextCovered
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Id of the run on screen, 0 while hidden. Every sign-in gets a new id. */
export function loginProgressRun(): number {
  return run
}

export function useLoginProgressRun(): number {
  return useSyncExternalStore(subscribe, loginProgressRun)
}

/**
 * Whether the screen has covered the page underneath. Until then that page
 * must stay as it is — the redirect waits (GuestOnly in router.tsx) — or the
 * console would show through the screen while it fades in.
 */
export function loginProgressCovered(): boolean {
  return covered
}

export function useLoginProgressCovered(): boolean {
  return useSyncExternalStore(subscribe, loginProgressCovered)
}

export function startLoginProgress(): void {
  const id = ++lastRun
  clearTimeout(coverTimer)
  setState(id, false)
  // A timer, not a signal from the screen: the redirect must never depend
  // on an animation having run.
  coverTimer = setTimeout(() => {
    if (id === run) setState(id, true)
  }, LOGIN_PROGRESS_COVER_MS)
}

/** Hides the screen. The id of an earlier run (finishing late) is ignored. */
export function endLoginProgress(id: number = run): void {
  if (id !== run) return
  clearTimeout(coverTimer)
  setState(0, false)
}

/**
 * Starts a run on every fresh login. The listener runs inside the auth
 * publish, so the screen is part of the very render that leaves the sign-in
 * page: nothing else is painted in between.
 */
export function watchLogins(auth: AuthSource): () => void {
  let previous = auth.getSnapshot().status
  return auth.subscribe(() => {
    const next = auth.getSnapshot().status
    if (isFreshLogin(previous, next)) startLoginProgress()
    // Signed out again before arriving: there is nothing left to enter.
    else if (next !== "authenticated") endLoginProgress()
    previous = next
  })
}

// ---- What the bar is waiting for --------------------------------------------

/** `route`: the page's code is loading. `data`: its first requests are. */
export type LoginProgressPhase = "route" | "data" | "done"

/** Requests must stay idle this long to count as settled: pages chain them. */
const QUIET_MS = 150
/** A page still loading after this long is shown with its own skeletons. */
const DATA_WAIT_MS = 2500
/** The console is never held back longer (e.g. the page failed to load). */
const MAX_MS = 8000

/**
 * Tracks one run. Call the result every frame with the time, whether the
 * destination page is on screen (`arrived`) and whether it is still loading
 * data (`fetching`). "done" is final.
 */
export function createPhaseTracker(startedAt: number) {
  let arrivedAt: number | null = null
  let quietSince: number | null = null
  let done = false

  return (
    now: number,
    arrived: boolean,
    fetching: boolean
  ): LoginProgressPhase => {
    if (done) return "done"
    if (arrived && arrivedAt === null) arrivedAt = now
    if (!arrived || fetching) quietSince = null
    else if (quietSince === null) quietSince = now

    done =
      (quietSince !== null && now - quietSince >= QUIET_MS) ||
      (arrivedAt !== null && now - arrivedAt >= DATA_WAIT_MS) ||
      now - startedAt >= MAX_MS
    if (done) return "done"
    return arrived ? "data" : "route"
  }
}

// ---- How the bar moves ------------------------------------------------------

export interface LoginProgressBar {
  /** 0–1. */
  progress: number
  /** Per millisecond. */
  velocity: number
}

/** While waiting, the bar eases toward a ceiling it never reaches. */
const WAITING = {
  route: { ceiling: 0.42, tau: 380 },
  data: { ceiling: 0.9, tau: 520 },
} as const
/** Once everything is ready: the whole bar in two thirds of a second. */
const FINISH_SPEED = 1.5 / 1000
/** Speed changes are eased over this long. Under a quarter of the shortest
    `tau`, so easing toward a ceiling cannot overshoot it. */
const SPEED_EASE_MS = 80

/**
 * The bar after `dt` ms. It always moves, but never claims more than what
 * has really happened: each waiting phase has a ceiling, approached ever more
 * slowly, and only "done" runs to the end. It never goes backwards.
 */
export function advanceBar(
  bar: LoginProgressBar,
  phase: LoginProgressPhase,
  dt: number
): LoginProgressBar {
  const ceiling = phase === "done" ? 1 : WAITING[phase].ceiling
  const wanted =
    phase === "done"
      ? FINISH_SPEED
      : Math.max(0, ceiling - bar.progress) / WAITING[phase].tau
  const velocity =
    bar.velocity + (wanted - bar.velocity) * (1 - Math.exp(-dt / SPEED_EASE_MS))
  const progress = Math.max(
    bar.progress,
    Math.min(ceiling, bar.progress + velocity * dt)
  )
  return { progress, velocity }
}

/**
 * Stage shown above the bar. It follows the bar, not the phase, so a phase
 * that passes in a few milliseconds never flashes its label: 0 until the bar
 * is past the route ceiling (only possible once the page is on screen), 1
 * until it is full, then 2.
 */
export function progressStage(progress: number): 0 | 1 | 2 {
  if (progress >= 1) return 2
  return progress > WAITING.route.ceiling ? 1 : 0
}

// ---- Where the brand travels ------------------------------------------------

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">

const px = (value: number) => `${Math.round(value * 100) / 100}px`

/**
 * The transform that draws an element lying at `from` over `to`, for the
 * default transform origin (the centre). The screen's logo and name start on
 * the sign-in page's brand and end on the console's, so the brand never
 * leaves the screen. Both are scaled by width: the logo is square and the
 * name keeps its type size.
 */
export function brandFlight(from: Box, to: Box): string {
  const x = to.left + to.width / 2 - (from.left + from.width / 2)
  const y = to.top + to.height / 2 - (from.top + from.height / 2)
  const scale = from.width > 0 ? to.width / from.width : 1
  return `translate(${px(x)}, ${px(y)}) scale(${Math.round(scale * 1e4) / 1e4})`
}
