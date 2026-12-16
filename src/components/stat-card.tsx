import type { ReactNode } from "react"

import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * KPI card (demo.html `.stat-card`): figure first, unit as a quiet tag,
 * label underneath. Flat, no decorative icon, not clickable (so no lift).
 */
export function StatCard({
  label,
  value,
  unit,
  loading = false,
  action,
}: {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  loading?: boolean
  action?: ReactNode
}) {
  return (
    <Card className="justify-between gap-2 px-5 py-5">
      <div className="flex min-h-9 items-center gap-2">
        {loading ? (
          <Skeleton className="h-8 w-32 rounded-lg bg-sk-strong" />
        ) : (
          <span className="min-w-0 truncate text-2xl leading-normal font-semibold tracking-[-0.3px] tabular-nums">
            {value}
          </span>
        )}
        {/* Demo: the unit tag sits at the far end of the figure row. */}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {unit && !loading && (
            <span className="rounded-md bg-nav-active px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {unit}
            </span>
          )}
          {action}
        </span>
      </div>
      <div className="flex min-h-6 items-center text-sm text-muted-foreground">
        {label}
      </div>
    </Card>
  )
}

/**
 * KPI card read top-down (dashboard): a small icon with the label, the
 * figure, then a one-line caption (e.g. the lifetime total under today's
 * figure), and optionally the figure's trend line to their right. The row
 * heights are fixed so loading and masking do not jump.
 */
export function SummaryStatCard({
  icon: Icon,
  label,
  value,
  caption,
  trend,
  loading = false,
  captionLoading = loading,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: ReactNode
  value: ReactNode
  caption?: ReactNode
  /** A sparkline of the figure, right of the figure and its caption. */
  trend?: ReactNode
  loading?: boolean
  /** The caption's figure may come from a slower query than the main one. */
  captionLoading?: boolean
  action?: ReactNode
}) {
  return (
    <Card className="gap-2 px-5 py-5">
      <div className="flex min-h-8 items-center gap-2 text-sm text-muted-foreground">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 truncate">{label}</span>
        {action && (
          <span className="ml-auto flex shrink-0 items-center">{action}</span>
        )}
      </div>
      <div className="flex items-end">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex h-10 items-center">
            {loading ? (
              <Skeleton className="h-8 w-32 rounded-lg bg-sk-strong" />
            ) : (
              <span className="min-w-0 truncate text-3xl leading-10 font-semibold tracking-[-0.4px] tabular-nums">
                {value}
              </span>
            )}
          </div>
          <div className="flex min-h-5 items-center text-sm text-muted-foreground tabular-nums">
            {captionLoading ? (
              <Skeleton className="h-4 w-24 rounded-md bg-sk-soft" />
            ) : (
              // Spans the row, so a click target overlaid past the caption's
              // figure (dashboard MaskToggle) is not clipped by the truncation.
              <span className="min-w-0 flex-1 truncate">{caption}</span>
            )}
          </div>
        </div>
        {/* The figure and its caption come first: the trend only takes the
            width they leave (at most 96px, at the card's edge), so it never
            truncates them, and with less than 48px left it is not shown. */}
        {trend && !loading && (
          <div className="@container/trend ml-auto max-w-24 min-w-0 flex-[1_1_0%]">
            <div className="hidden @[3rem]/trend:block">{trend}</div>
          </div>
        )}
      </div>
    </Card>
  )
}

// Muted tiles drawn from the token data palette (index.css --data-*), so the
// cards and the call table read as one set of colours.
const ICON_TONE = {
  slate: "bg-data-input/12 text-data-input",
  sage: "bg-data-output/12 text-data-output",
  sand: "bg-data-cache-read/14 text-data-cache-read",
  mauve: "bg-data-cache-write/12 text-data-cache-write",
} as const

/**
 * KPI card with a tinted icon tile: label, figure, then a one-line caption
 * (e.g. the input/output split under a token total).
 */
export function IconStatCard({
  icon: Icon,
  tone,
  label,
  value,
  caption,
  loading = false,
  refreshing = false,
}: {
  icon: React.ComponentType<{ className?: string }>
  tone: keyof typeof ICON_TONE
  label: string
  value: ReactNode
  caption?: ReactNode
  loading?: boolean
  /** The figure shown is the previous one while the next is computed. */
  refreshing?: boolean
}) {
  return (
    <Card className="flex-row items-start gap-4 px-5 py-5">
      {/* Corner tile: R30 card − 20px padding = r10. */}
      <span
        aria-hidden="true"
        className={`flex size-11 shrink-0 items-center justify-center rounded-md ${ICON_TONE[tone]}`}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-medium text-foreground/80">{label}</span>
        {loading ? (
          <Skeleton className="my-0.5 h-7 w-28 rounded-lg bg-sk-strong" />
        ) : (
          <span
            className="refreshing-value truncate font-mono text-2xl leading-tight font-bold tracking-[-0.3px] tabular-nums"
            data-refreshing={refreshing}
            aria-busy={refreshing || undefined}
          >
            {value}
          </span>
        )}
        {caption && !loading && (
          <span className="truncate text-sm text-muted-foreground tabular-nums">
            {caption}
          </span>
        )}
      </div>
    </Card>
  )
}
