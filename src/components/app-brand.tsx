import { NavLink } from "react-router"
import { useQuery } from "@tanstack/react-query"

import { BlipLogo } from "@/components/blip-logo"
import { cn } from "@/lib/utils"
import { siteQueries } from "@/queries/site"

const APP_NAME = "MLTVRS"

function withV(version: string) {
  return /^v/i.test(version) ? version : `v${version}`
}

/** Front-end version from package.json; back-end from `/api/status`. */
export function useVersions() {
  const { data } = useQuery(siteQueries.status())
  return {
    fe: withV(__APP_VERSION__),
    be: data?.version ? withV(data.version) : "未知",
  }
}

/** Animated Blip mascot; palette follows the `.dark` theme class. */
function Logo({ className }: { className?: string }) {
  return <BlipLogo className={className} />
}

/** Logo tile: the artwork carries its own rounded-square background. */
export function BrandMark({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  return (
    <Logo
      className={cn("shrink-0", compact ? "size-8" : "size-[42px]", className)}
    />
  )
}

/**
 * Static brand for pages outside the shell (sign-in, 404).
 *
 * `data-brand` / `data-brand-name` mark a brand and its name for the
 * post-login progress screen, whose own brand starts on the sign-in page's
 * and lands on the console's (components/login-progress.tsx).
 */
export function AppBrand({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex items-center select-none",
        compact ? "gap-2.5" : "gap-3",
        className
      )}
      aria-label={APP_NAME}
      data-brand=""
    >
      <BrandMark compact={compact} />
      <span
        className="text-base font-semibold tracking-[0.4px]"
        data-brand-name=""
      >
        {APP_NAME}
      </span>
    </span>
  )
}

/** Rail brand: logo (links home) + name. */
export function RailBrand({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="rail-brand" data-brand="">
      <NavLink
        to="/dashboard"
        className="rail-logo"
        aria-label={`${APP_NAME} · 返回总览`}
        onClick={onNavigate}
      >
        <Logo className="size-full" />
      </NavLink>

      <span
        className="rail-brand-name fade-item"
        aria-hidden="true"
        data-brand-name=""
      >
        {APP_NAME}
      </span>
    </div>
  )
}
