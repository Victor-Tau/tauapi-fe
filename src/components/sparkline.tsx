import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { PointerEvent } from "react"
import { createPortal } from "react-dom"

import { sparklineCoords, sparklinePath } from "@/lib/sparkline"
import { cn } from "@/lib/utils"

export interface SparkPoint {
  /** When the point is, as the tooltip's heading ("08:00"). */
  title: string
  value: number
  /** The value as displayed ("¥ 0.020"). */
  text: string
}

interface Hover {
  index: number
  /** The hovered point in viewport coordinates. */
  x: number
  y: number
}

/**
 * A small trend line beside a figure (dashboard KPI cards): no axes, zero on
 * the bottom edge and the period's peak on the top, the latest point marked
 * with a dot. Pointing at it shows the nearest point's time and value.
 *
 * The line is an SVG stretched over the plot box (its stroke keeps its
 * width); the dots are HTML placed by percentage, so they stay round.
 */
export function Sparkline({
  points,
  name,
  label,
  interactive = true,
  className,
}: {
  points: readonly SparkPoint[]
  /** What the line shows, for screen readers ("今日消费逐小时走势"). */
  name: string
  /** The value's name in the tooltip ("消费"). */
  label: string
  /** False while the figure is masked: the shape stays, the values do not show. */
  interactive?: boolean
  className?: string
}) {
  const plot = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const coords = useMemo(
    () => sparklineCoords(points.map((point) => point.value)),
    [points],
  )
  const path = useMemo(() => sparklinePath(coords), [coords])
  const hovering = hover !== null

  // The viewport position goes stale once anything scrolls or resizes.
  useEffect(() => {
    if (!hovering) return
    const clear = () => setHover(null)
    window.addEventListener("scroll", clear, true)
    window.addEventListener("resize", clear)
    return () => {
      window.removeEventListener("scroll", clear, true)
      window.removeEventListener("resize", clear)
    }
  }, [hovering])

  const last = coords.at(-1)
  if (!last) return null

  function track(event: PointerEvent) {
    const rect = plot.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    const ratio = (event.clientX - rect.left) / rect.width
    const index = Math.min(
      coords.length - 1,
      Math.max(0, Math.round(ratio * (coords.length - 1))),
    )
    const point = coords[index]!
    const x = rect.left + (point.x / 100) * rect.width
    const y = rect.top + (point.y / 100) * rect.height
    setHover((current) =>
      current?.index === index && current.x === x && current.y === y
        ? current
        : { index, x, y },
    )
  }

  // A stale index (the data changed under the pointer) shows nothing.
  const active = interactive && hover ? points[hover.index] : undefined
  const activeCoord = active ? coords[hover!.index] : undefined

  return (
    <div
      role="img"
      aria-label={describe(name, points, interactive)}
      // The padding is hover target and room for the end dot's halo.
      className={cn("h-12 touch-pan-y p-2", className)}
      onPointerMove={interactive ? track : undefined}
      onPointerDown={interactive ? track : undefined}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
    >
      <div ref={plot} className="relative size-full">
        {path && (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="spark-line absolute inset-0 size-full overflow-visible"
          >
            <path
              d={path}
              fill="none"
              stroke="var(--chart-stroke)"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        {activeCoord && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 w-px -translate-x-1/2 bg-muted-foreground/30"
            style={{ left: `${activeCoord.x}%` }}
          />
        )}
        {/* The latest point: a dot in a soft halo. */}
        <span
          aria-hidden="true"
          className="spark-dot absolute size-4 -translate-1/2 rounded-full bg-(--spark-stroke)/14"
          style={{ left: `${last.x}%`, top: `${last.y}%` }}
        >
          <span className="absolute inset-1 rounded-full bg-(--spark-stroke)" />
        </span>
        {activeCoord && (
          // Ringed in the card colour so it reads where it crosses the line.
          <span
            aria-hidden="true"
            className="absolute size-3 -translate-1/2 rounded-full border-2 border-card bg-(--spark-stroke)"
            style={{ left: `${activeCoord.x}%`, top: `${activeCoord.y}%` }}
          />
        )}
      </div>
      {active && (
        <SparkTooltip hover={hover!} title={active.title} label={label}>
          {active.text}
        </SparkTooltip>
      )}
    </div>
  )
}

/** "今日消费逐小时走势：00:00 至 08:00，最高 ¥ 0.020（02:00）". */
function describe(
  name: string,
  points: readonly SparkPoint[],
  withValues: boolean,
): string {
  const range = `${points[0]!.title} 至 ${points.at(-1)!.title}`
  if (!withValues) return `${name}：${range}`
  const peak = points.reduce((best, point) =>
    point.value > best.value ? point : best,
  )
  if (peak.value <= 0) return `${name}：${range}，暂无用量`
  return `${name}：${range}，最高 ${peak.text}（${peak.title}）`
}

const TOOLTIP_GAP = 10
const VIEWPORT_MARGIN = 8

/** Above the hovered point (below when there is no room), kept on screen. */
function SparkTooltip({
  hover,
  title,
  label,
  children,
}: {
  hover: Hover
  title: string
  label: string
  children: string
}) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const { width, height } = element.getBoundingClientRect()
    const left = Math.min(
      Math.max(hover.x - width / 2, VIEWPORT_MARGIN),
      window.innerWidth - width - VIEWPORT_MARGIN,
    )
    const above = hover.y - height - TOOLTIP_GAP
    const top = above >= VIEWPORT_MARGIN ? above : hover.y + TOOLTIP_GAP
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    element.style.visibility = "visible"
  }, [hover, title, children])

  return createPortal(
    <div
      ref={ref}
      // Hidden until measured and placed, so it never flashes at 0,0.
      style={{ visibility: "hidden" }}
      className="pointer-events-none fixed top-0 left-0 z-50 w-max rounded-xl bg-popover px-3 py-2 text-xs text-popover-foreground shadow-popover"
    >
      <div className="font-medium tabular-nums">{title}</div>
      <div className="mt-1 text-muted-foreground tabular-nums">
        {label} <span className="font-medium text-foreground">{children}</span>
      </div>
    </div>,
    document.body,
  )
}
