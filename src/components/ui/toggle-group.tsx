import * as React from "react"
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group"
import { type VariantProps } from "class-variance-authority"
import { cn } from "cn"

import { toggleVariants } from "@/components/ui/toggle"

// Edited after generation: the outline variant renders as a segmented pill
// control (container r12 = item r8 + padding 4) instead of joined buttons.
// One pill slides under the selected item (the recharge amount picker's
// motion): it is measured from the pressed item, so items may have any width.

/** Selected item of an outline group; the pill follows it. */
const PRESSED_ITEM = ':scope > [data-slot="toggle-group-item"][data-pressed]'

/**
 * Keeps the pill on the pressed item. Selection changes (data-pressed flips,
 * whether the group is controlled or not) slide it; size changes (layout,
 * fonts, labels) and the first placement snap, so it never slides in from
 * the corner.
 */
function useSegmentPill(enabled: boolean) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const pillRef = React.useRef<HTMLSpanElement>(null)

  React.useLayoutEffect(() => {
    const root = rootRef.current
    const pill = pillRef.current
    if (!enabled || !root || !pill) return undefined
    let placed = false

    const place = (animate: boolean) => {
      const item = root.querySelector<HTMLElement>(PRESSED_ITEM)
      if (!item) {
        pill.style.opacity = "0"
        return
      }
      const snap = !animate || !placed
      if (snap) pill.style.transition = "none"
      pill.style.width = `${item.offsetWidth}px`
      pill.style.height = `${item.offsetHeight}px`
      pill.style.translate = `${item.offsetLeft}px ${item.offsetTop}px`
      pill.style.opacity = "1"
      if (snap) {
        void pill.offsetWidth // commit the snapped position before re-enabling
        pill.style.transition = ""
      }
      placed = true
    }

    const resize = new ResizeObserver(() => place(false))
    const observeItems = () => {
      resize.observe(root)
      root
        .querySelectorAll('[data-slot="toggle-group-item"]')
        .forEach((item) => resize.observe(item))
    }
    const mutations = new MutationObserver(() => {
      observeItems()
      place(true)
    })

    place(false)
    observeItems()
    mutations.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-pressed"],
    })
    return () => {
      resize.disconnect()
      mutations.disconnect()
    }
  }, [enabled])

  return { rootRef, pillRef }
}
const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    orientation?: "horizontal" | "vertical"
  }
>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
})

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  children,
  ...props
}: ToggleGroupPrimitive.Props &
  VariantProps<typeof toggleVariants> & {
    spacing?: number
    orientation?: "horizontal" | "vertical"
  }) {
  const segmented = variant === "outline"
  const { rootRef, pillRef } = useSegmentPill(segmented)

  return (
    <ToggleGroupPrimitive
      ref={rootRef}
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group relative flex w-fit flex-row items-center gap-[--spacing(var(--gap))] rounded-lg data-vertical:flex-col data-vertical:items-stretch data-[variant=outline]:gap-1 data-[variant=outline]:bg-(--control-bg) data-[variant=outline]:p-1 data-[variant=outline]:[--control-hover:color-mix(in_oklab,var(--control-bg),var(--foreground)_11%)]",
        className
      )}
      {...props}
    >
      {segmented && (
        <span
          ref={pillRef}
          aria-hidden
          data-slot="toggle-group-pill"
          className="segment-pill pointer-events-none absolute top-0 left-0 rounded-sm bg-popover opacity-0 shadow-[0_2px_6px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)] dark:bg-[color-mix(in_oklab,var(--control-bg),white_10%)] dark:shadow-none"
        />
      )}
      <ToggleGroupContext.Provider
        value={{ variant, size, spacing, orientation }}
      >
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive>
  )
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext)

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 focus:z-10 focus-visible:z-10 group-data-[variant=outline]/toggle-group:relative group-data-[variant=outline]/toggle-group:z-1 group-data-[variant=outline]/toggle-group:h-7 group-data-[variant=outline]/toggle-group:min-w-0 group-data-[variant=outline]/toggle-group:rounded-sm",
        // The pill is the selected background; no per-item fill or bounce.
        "group-data-[variant=outline]/toggle-group:data-pressed:animate-none group-data-[variant=outline]/toggle-group:data-pressed:bg-transparent",
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        className
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  )
}

export { ToggleGroup, ToggleGroupItem }
