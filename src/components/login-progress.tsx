import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useLocation } from "react-router"

import { AppBrand } from "@/components/app-brand"
import { BLIP_BODY, BlipBody } from "@/components/blip-logo"
import {
  advanceBar,
  brandFlight,
  createPhaseTracker,
  endLoginProgress,
  progressStage,
  useLoginProgressRun,
} from "@/lib/login-progress"

/**
 * Full-screen progress between a sign-in and the console: the brand at the
 * top left, exactly where the sign-in page has it; along the bottom, Blip
 * running on a track and leaving a tick for every step, the stage above it
 * and a pixel percentage at the right.
 *
 * The bar follows what is really loading — the destination page's code, then
 * its first requests (lib/login-progress.ts) — and lifts once both are done,
 * so the console appears complete instead of through its skeletons.
 *
 * Both ends are transitions. Coming in, the screen fades over the sign-in
 * page — kept underneath until it is covered (GuestOnly in router.tsx) —
 * while the brand holds its place. Lifting, the bar sinks away, the brand
 * glides onto the console's own and the console's parts rise in.
 * Styles: styles/login-progress.css.
 *
 * docs/login-progress.html is a standalone copy for review (replay, slow
 * motion, any percentage); keep it in sync when this changes.
 */

const STAGES = ["正在开启传送门", "正在同步账户数据", "抵达控制台"] as const

/** Blip's arrival hop at 100%, before the screen lifts. */
const HOLD_MS = 300
/** The lift, to the end of the console's entrance. Keep in sync with the
    "Lifting" rules in styles/login-progress.css (longest delay + duration). */
const LEAVE_MS = 850
/** The brand's glide between its places on the two pages. */
const BRAND_MS = 460
/** A part with nowhere to go (the name, over the collapsed rail) fades. */
const BRAND_FADE_MS = 220
/** --ease-swift-fluid: script animations cannot read the CSS variable. */
const SWIFT_FLUID = "cubic-bezier(0.32, 0.72, 0, 1)"

/** Longest gap counted between two frames: a tab coming back from the
    background resumes where it was instead of leaping ahead. */
const MAX_FRAME_MS = 50

/** 4×7 pixel digits, rows top to bottom, as one square sub-path per pixel. */
const DIGITS = [
  "1111 1001 1001 1001 1001 1001 1111",
  "0010 0110 0010 0010 0010 0010 0111",
  "1111 0001 0001 1111 1000 1000 1111",
  "1111 0001 0001 1111 0001 0001 1111",
  "1001 1001 1001 1111 0001 0001 0001",
  "1111 1000 1000 1111 0001 0001 1111",
  "1111 1000 1000 1111 1001 1001 1111",
  "1111 0001 0001 0001 0001 0001 0001",
  "1111 1001 1001 1111 1001 1001 1111",
  "1111 1001 1001 1111 0001 0001 1111",
].map((rows) =>
  rows
    .split(" ")
    .flatMap((row, y) =>
      Array.from(row, (bit, x) => (bit === "1" ? `M${x} ${y}h1v1h-1z` : ""))
    )
    .join("")
)

/**
 * The percentage in Blip's own hand: blocky pixels with the corners rounded
 * by a stroke in the fill colour, the way the body's are.
 */
function PixelNumber({ value }: { value: number }) {
  const digits = Array.from(String(value), Number)
  return (
    <span className="login-progress-number">
      {digits.map((digit, index) => (
        // Keyed from the right, so the units digit is always the same element.
        <svg
          key={digits.length - index}
          viewBox="-0.2 -0.2 4.4 7.4"
          focusable="false"
        >
          <path d={DIGITS[digit]} />
        </svg>
      ))}
    </span>
  )
}

/**
 * Blip without the logo's plate. The echoes trail behind while it runs and
 * swing back into the logo's pose on arrival (styles/login-progress.css);
 * `.blip` provides the palette of the current theme.
 */
function Runner({ arrived }: { arrived: boolean }) {
  return (
    <svg
      viewBox="51 61 138 118"
      focusable="false"
      className="blip login-progress-runner"
    >
      <g className="login-progress-hop">
        <g className="blip-echo blip-echo-2">
          <path d={BLIP_BODY} />
        </g>
        <g className="blip-echo blip-echo-1">
          <path d={BLIP_BODY} />
        </g>
        <BlipBody state={arrived ? "happy" : "code"} />
      </g>
    </svg>
  )
}

type BrandPart = HTMLElement | SVGElement

/** The brand's logo and name, inside any `[data-brand]` (app-brand.tsx). */
const BRAND_PARTS = [".blip", "[data-brand-name]"] as const

function isShown(part: BrandPart | null | undefined): part is BrandPart {
  return (
    !!part &&
    part.getClientRects().length > 0 &&
    getComputedStyle(part).opacity !== "0"
  )
}

/**
 * Moves the screen's brand "in" from, or "out" onto, the brand of the page
 * underneath: the sign-in page's on the way in (the same place, so it simply
 * stays), the console's on the way out (the rail's logo, or the phone
 * header's logo and name). A part without a counterpart fades instead.
 *
 * Returns the page's parts it stands in for, now hidden so that neither
 * shows twice; the caller makes them visible again when the screen is gone.
 */
function flyBrand(screen: HTMLElement, direction: "in" | "out"): BrandPart[] {
  const page = Array.from(document.querySelectorAll("[data-brand]")).find(
    (brand) =>
      !screen.contains(brand) &&
      isShown(brand.querySelector<BrandPart>(BRAND_PARTS[0]))
  )
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const covered: BrandPart[] = []

  for (const selector of BRAND_PARTS) {
    const own = screen.querySelector<BrandPart>(`[data-brand] ${selector}`)
    if (!own) continue
    const other = page?.querySelector<BrandPart>(selector)
    const home: Keyframe = { opacity: 1, transform: "none" }
    const away: Keyframe = isShown(other)
      ? {
          opacity: 1,
          transform: brandFlight(
            own.getBoundingClientRect(),
            other.getBoundingClientRect()
          ),
        }
      : { opacity: 0, transform: "none" }
    own.animate(direction === "in" ? [away, home] : [home, away], {
      duration: still ? 0 : isShown(other) ? BRAND_MS : BRAND_FADE_MS,
      easing: SWIFT_FLUID,
      fill: "both",
    })
    if (isShown(other)) {
      other.style.visibility = "hidden"
      covered.push(other)
    }
  }
  return covered
}

function LoginProgressScreen({ run }: { run: number }) {
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  // Where the sign-in happened. React Router commits a navigation only when
  // the next page has loaded and rendered, so a different committed path
  // means the destination is on screen (under this layer).
  const [origin] = useState(pathname)
  const arrived = pathname !== origin
  const arrivedRef = useRef(arrived)
  useEffect(() => {
    arrivedRef.current = arrived
  }, [arrived])

  const screenRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [percent, setPercent] = useState(0)
  const [stage, setStage] = useState<0 | 1 | 2>(0)
  const [leaving, setLeaving] = useState(false)

  // One requestAnimationFrame loop per run. The bar position goes straight
  // to a CSS variable; React only renders when the number or stage changes.
  // A layout effect: the brand is placed before the first paint, and the
  // console's brand is handed back in the very commit that removes the screen.
  useLayoutEffect(() => {
    const screen = screenRef.current
    const covered = screen ? flyBrand(screen, "in") : []
    let frame = 0
    let timer: number | undefined
    let last = performance.now()
    let bar = { progress: 0, velocity: 0 }
    const phaseAt = createPhaseTracker(last)

    function tick(now: number) {
      const dt = Math.min(Math.max(now - last, 0), MAX_FRAME_MS)
      last = now
      const fetching = queryClient.isFetching() > 0
      bar = advanceBar(bar, phaseAt(now, arrivedRef.current, fetching), dt)
      trackRef.current?.style.setProperty("--progress", bar.progress.toFixed(4))
      setPercent(Math.floor(bar.progress * 100))
      setStage(progressStage(bar.progress))
      if (bar.progress < 1) {
        frame = requestAnimationFrame(tick)
        return
      }
      timer = window.setTimeout(() => {
        if (screen) covered.push(...flyBrand(screen, "out"))
        setLeaving(true)
        timer = window.setTimeout(() => endLoginProgress(run), LEAVE_MS)
      }, HOLD_MS)
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      for (const part of covered) part.style.visibility = ""
    }
  }, [queryClient, run])

  return (
    <div
      ref={screenRef}
      className="login-progress"
      data-done={stage === 2}
      data-leaving={leaving}
      role="status"
    >
      <span className="sr-only">正在进入控制台</span>
      <AppBrand className="login-progress-brand" />
      <div className="login-progress-bar" aria-hidden="true">
        <div ref={trackRef} className="login-progress-track">
          <span key={stage} className="login-progress-label swap-value">
            {STAGES[stage]}
          </span>
          <span className="login-progress-ticks" />
          <span className="login-progress-rail">
            <Runner arrived={stage === 2} />
          </span>
        </div>
        <PixelNumber value={percent} />
      </div>
    </div>
  )
}

/** Mounted once above the routes (router.tsx), so it outlives the redirect. */
export function LoginProgress() {
  const run = useLoginProgressRun()
  // Keyed by run: a new sign-in always starts from zero.
  return run ? <LoginProgressScreen key={run} run={run} /> : null
}
