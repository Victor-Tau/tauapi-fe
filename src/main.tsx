import { StrictMode, useLayoutEffect } from "react"
import { createRoot } from "react-dom/client"
import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "react-router/dom"

import "./index.css"
import { apiClient } from "@/api/request"
import { ThemeProvider, useTheme } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { watchLogins } from "@/lib/login-progress"
import { endBootSweep } from "@/lib/sweep"
import { queryClient } from "@/queries/client"
import { router } from "@/router"

// A sign-in made in this tab is followed by the progress screen
// (components/login-progress.tsx); restoring a session below is not.
watchLogins(apiClient)

// Resume the session from the httpOnly refresh cookie. Failures surface through
// the auth snapshot ("error" status), which the sign-in page offers to retry.
void apiClient.restore().catch(() => undefined)

function ThemedToaster() {
  const { theme } = useTheme()
  // `dir` is explicit: sonner's default reads getComputedStyle(<html>) on
  // every render, forcing a full style/layout pass in the middle of a theme
  // switch (this component re-renders whenever the theme changes).
  return (
    <Toaster
      theme={theme}
      dir="ltr"
      position="top-center"
      richColors={false}
    />
  )
}

/**
 * Hands the loading sweep over from index.html to the app. Placed after the
 * router: a loading screen in the same first render takes its hold before
 * this one is dropped, so the sweep never blinks in between.
 */
function BootSweepEnd() {
  useLayoutEffect(endBootSweep, [])
  return null
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider storageKey="api-console-theme">
        <TooltipProvider>
          <RouterProvider router={router} />
          <BootSweepEnd />
          <ThemedToaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>
)
