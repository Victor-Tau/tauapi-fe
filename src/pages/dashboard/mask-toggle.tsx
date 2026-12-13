import type { KeyboardEvent, MouseEvent, ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * A dashboard figure that hides itself when clicked (e.g. while sharing the
 * screen) and shows again on the next click. Each figure toggles on its own.
 *
 * - `value`: a card's headline figure; truncates within its row.
 * - `caption`: a figure inside a caption sentence (e.g. "累计消费 ¥12.00").
 * - `inline`: a figure in running text (e.g. the ranking's amounts).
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
  variant: "value" | "caption" | "inline"
  isolate?: boolean
  className?: string
  children: ReactNode
}) {
  function handleClick(event: MouseEvent) {
    if (isolate) event.stopPropagation()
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
        "cursor-pointer rounded-sm text-left outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        // Overflow hidden moves an inline-block's baseline to its bottom
        // edge, so the truncating headline is top-aligned in its 40px line.
        variant === "value" && "max-w-full truncate align-top",
        variant === "caption" && "hover:text-foreground",
        variant === "inline" && "hover:opacity-70",
        className
      )}
      aria-label={hidden ? `${label}（已隐藏，点击显示）` : undefined}
      aria-pressed={hidden}
      title={hidden ? "点击显示" : "点击隐藏"}
      onClick={handleClick}
      onKeyDown={stopKey}
      onKeyUp={stopKey}
    >
      {hidden ? (
        variant === "caption" ? (
          <CaptionMask />
        ) : (
          <MaskedValue short={variant === "inline"} />
        )
      ) : (
        children
      )}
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
