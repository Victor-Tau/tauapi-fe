import { useState } from "react"
import type { KeyboardEvent, MouseEvent, ReactNode } from "react"

import { cn } from "@/lib/utils"

/** The widest figure a card is laid out for (8 digits). */
const MAX_FIGURE = "99999999"

/**
 * A dashboard figure that hides itself when clicked (e.g. while sharing the
 * screen) and shows again on the next click. Each figure toggles on its own.
 *
 * - `value`: a card's headline figure. The target is the full 40px row and
 *   at least as wide as the largest figure a card shows, 8 digits
 *   ("99999999", measured by an invisible copy in the figure's own font), so
 *   it does not shrink to a short figure or jump when the mask replaces it.
 * - `caption`: a figure inside a caption sentence (e.g. "累计消费 ¥12.00").
 *   Text may follow it ("累计 12 次请求"), so the 8-digit target is a
 *   transparent overlay that leaves the sentence's layout alone. Its row
 *   must not clip it (the caption box spans the row).
 * - `cell`: a figure filling a table cell (the ranking's amounts): the whole
 *   cell is the target, figure right-aligned.
 *
 * Motion follows styles/motion.css: the swap is the shared in-place change
 * (`swap-value`, played only on a toggle, not when the figure first loads)
 * and the press is the shared spring (`press`).
 *
 * `isolate` keeps the click (and Enter / Space) from reaching an enclosing
 * clickable element, such as the monthly spend card that opens the ranking.
 */
export function MaskToggle({
  hidden,
  onToggle,
  label,
  variant,
  isolate = false,
  className,
  children,
}: {
  hidden: boolean
  onToggle: () => void
  /** What the figure is, for screen readers (e.g. "今日消费"). */
  label: string
  variant: "value" | "caption" | "cell"
  isolate?: boolean
  className?: string
  children: ReactNode
}) {
  // Only a toggle animates; a figure arriving with its data does not.
  const [toggled, setToggled] = useState(false)

  function handleClick(event: MouseEvent) {
    if (isolate) event.stopPropagation()
    setToggled(true)
    onToggle()
  }
  function stopKey(event: KeyboardEvent) {
    if (isolate && (event.key === "Enter" || event.key === " ")) {
      event.stopPropagation()
    }
  }

  return (
    <button
      type="button"
      className={cn(
        "press cursor-pointer rounded-md outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        variant === "value" &&
          "inline-grid h-10 max-w-full items-center text-left align-top [--press-scale:0.97]",
        variant === "caption" &&
          "relative inline-block transition-colors [--press-scale:0.94] hover:text-foreground",
        variant === "cell" &&
          "flex h-full w-full items-center justify-end text-right [--press-scale:0.96] hover:opacity-70",
        className
      )}
      aria-label={hidden ? `${label}（已隐藏，点击显示）` : undefined}
      aria-pressed={hidden}
      title={hidden ? "点击显示" : "点击隐藏"}
      onClick={handleClick}
      onKeyDown={stopKey}
      onKeyUp={stopKey}
    >
      {/* The 8-digit sizer: in flow (same grid cell) for a headline, a
          transparent overlay inside a caption. Not `invisible` there:
          hidden boxes do not take clicks. */}
      {variant === "value" && (
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {MAX_FIGURE}
        </span>
      )}
      {variant === "caption" && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 min-w-full text-transparent select-none"
        >
          {MAX_FIGURE}
        </span>
      )}
      {/* Re-keyed on every toggle so the swap plays. */}
      <span
        key={hidden ? "mask" : "figure"}
        className={cn(
          "inline-block",
          toggled && "swap-value",
          variant === "value" && "col-start-1 row-start-1 min-w-0 truncate"
        )}
      >
        {hidden ? (
          variant === "caption" ? (
            <CaptionMask />
          ) : (
            <MaskedValue short={variant === "cell"} />
          )
        ) : (
          children
        )}
      </span>
    </button>
  )
}

/**
 * The mask for a hidden figure. Dots have no side bearing, so set flush with
 * the label they read as sitting too far left; a 1px optical inset fixes it
 * (padding, not a transform, so the truncating parent does not clip it).
 */
function MaskedValue({ short = false }: { short?: boolean }) {
  return (
    <span className="inline-block pl-px" aria-hidden="true">
      {short ? "•••••" : "••••••"}
    </span>
  )
}

/**
 * The mask inside a caption sentence (e.g. "累计消费 •••"): three dots set
 * larger than the 14px text so they read as dots, not as punctuation. The
 * box keeps the caption's 20px line (top-aligned) so the row does not grow;
 * the 1px lift centres the dots on the text beside them.
 */
function CaptionMask() {
  return (
    <span
      className="relative -top-px inline-block align-top text-[22px] leading-5"
      aria-hidden="true"
    >
      •••
    </span>
  )
}
