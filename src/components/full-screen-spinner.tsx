import { useLayoutEffect } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { holdSweep } from "@/lib/sweep"

/** Signed-out pages: sign in, register, forgot and reset password. */
const GUEST_PATH = /^\/(login|register|forgot-password|user\/reset)(\/|$)/

/**
 * Session restore / route hydration placeholder. Inside the console it is a
 * skeleton of the shell (rail + header + cards) lit by the shared shimmer;
 * on the signed-out pages it is the bare page with the loading sweep.
 */
export function FullScreenSpinner() {
  // Also rendered as the router's hydrate fallback, so read the URL directly.
  if (GUEST_PATH.test(window.location.pathname)) return <SweepScreen />

  return (
    <div className="flex min-h-svh bg-background" role="status">
      <span className="sr-only">加载中</span>
      <div className="hidden w-16 shrink-0 flex-col items-center gap-2 bg-sidebar pt-[13px] shadow-[inset_-1px_0_0_var(--border)] md:flex">
        <Skeleton className="size-[42px] rounded-[13px] bg-sk-strong" />
        <div className="mt-[23px] flex flex-col gap-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="size-8 rounded-lg" />
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-6 px-4 pt-6 md:px-10 md:pt-[26px]">
        <div className="flex flex-col gap-2.5 pb-1.5">
          <Skeleton className="h-7 w-52 rounded-lg bg-sk-strong" />
          <Skeleton className="h-4 w-36" />
        </div>
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-[104px] rounded-3xl bg-card" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-3xl bg-card" />
      </div>
    </div>
  )
}

/** An empty page under the full-screen sweep (lib/sweep.ts). */
function SweepScreen() {
  useLayoutEffect(holdSweep, [])
  return (
    <div className="min-h-svh bg-background" role="status">
      <span className="sr-only">加载中</span>
    </div>
  )
}
