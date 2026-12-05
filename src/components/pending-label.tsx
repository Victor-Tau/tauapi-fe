import { cn } from "cn"

import { Spinner } from "@/components/ui/spinner"

const LAYER =
  "col-start-1 row-start-1 inline-flex items-center justify-center [gap:inherit] transition-[opacity,visibility] duration-150 ease-(--ease-swift-snappy)"
const HIDDEN = "invisible opacity-0"

/**
 * Button content that keeps the button's size while it is busy. The idle
 * content and the busy content (spinner + text) share one grid cell, so the
 * wider of the two sets the width from the start and switching only
 * cross-fades: no layout shift around the button, no text jumping sideways
 * in full-width buttons.
 *
 * Icons in the idle content keep their `data-icon` (the button's padding
 * reads it); the spinner deliberately has none, so the padding never
 * changes between states.
 */
export function PendingLabel({
  pending,
  busy,
  reserve,
  className,
  children,
}: {
  pending: boolean
  /** Text shown next to the spinner. Defaults to the idle content. */
  busy?: React.ReactNode
  /** Never shown; only reserves width for a label the idle content will
   *  switch to (e.g. a countdown). */
  reserve?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      data-slot="pending-label"
      className={cn("inline-grid [gap:inherit]", className)}
    >
      {reserve !== undefined && (
        <span aria-hidden className={cn(LAYER, "invisible")}>
          {reserve}
        </span>
      )}
      <span className={cn(LAYER, pending && HIDDEN)}>{children}</span>
      <span className={cn(LAYER, !pending && HIDDEN)}>
        <Spinner aria-hidden role={undefined} />
        {busy ?? children}
      </span>
    </span>
  )
}
