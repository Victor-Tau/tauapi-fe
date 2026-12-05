import { useCallback, useEffect, useRef, type PointerEvent } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { prefetchRoute } from "@/pages/prefetch"

/** A pointer resting this long counts as intent; sweeping across the rail does not. */
const INTENT_DELAY_MS = 80

/**
 * Props for a link that warms its page's data on intent: the mouse resting
 * on it, keyboard focus, or the press itself (which starts the requests
 * before the click completes the navigation).
 */
export function useRoutePrefetch() {
  const queryClient = useQueryClient()
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return useCallback(
    (path: string) => {
      const prefetch = () => {
        window.clearTimeout(timer.current)
        prefetchRoute(queryClient, path)
      }
      return {
        onPointerEnter: (event: PointerEvent) => {
          if (event.pointerType !== "mouse") return
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(prefetch, INTENT_DELAY_MS)
        },
        onPointerLeave: () => window.clearTimeout(timer.current),
        onPointerDown: prefetch,
        onFocus: prefetch,
      }
    },
    [queryClient]
  )
}
