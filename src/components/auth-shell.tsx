import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"

import { errorMessage } from "@/api/errors"
import { AppBrand } from "@/components/app-brand"
import { AuthCaret } from "@/components/auth-caret"
import { ConnectionIndicator } from "@/components/connection-status"
import {
  LoginMascots,
  type LoginMascotsProps,
} from "@/components/login-mascots"
import { ModeToggle } from "@/components/mode-toggle"
import { siteQueries } from "@/queries/site"

// Underlined fields and pill buttons, after the "Welcome back!" mock-up.
// `auth-field` (styles/motion.css) draws the focus line over the hairline.
export const AUTH_LABEL = "text-base font-medium"
// Typed text is 16px at every width (the stock input drops to 14px on
// desktop), so it holds its own next to the thick caret; the placeholder hint
// is a quiet 13px.
export const AUTH_INPUT =
  "auth-field h-10 rounded-none border-b border-foreground/25 bg-transparent px-0 hover:border-foreground/45 focus-visible:ring-0 aria-invalid:border-destructive aria-invalid:ring-0 md:text-base placeholder:text-[13px]"
/** The input inside an `AUTH_INPUT_GROUP`. */
export const AUTH_GROUP_INPUT = "px-0 md:text-base placeholder:text-[13px]"
// `has-disabled:opacity-100`: a disabled button inside (send code before the
// human check passes) must not grey out a field that can still be typed in;
// a disabled input and button already dim themselves.
export const AUTH_INPUT_GROUP =
  "auth-field h-10 rounded-none border-b border-foreground/25 bg-transparent hover:border-foreground/45 has-disabled:opacity-100 has-[[data-slot=input-group-control]:focus-visible]:ring-0 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-0"
// Grows the clickable area of small buttons and links without changing looks.
export const AUTH_HIT = "relative after:absolute after:-inset-2"
export const AUTH_BUTTON = "h-12 rounded-full text-[15px]"
// Arrow inside a button: leans a little towards where it points on hover.
export const AUTH_ARROW =
  "transition-transform duration-200 ease-(--ease-swift-snappy) group-hover/button:translate-x-1"
/** The same for a back arrow: leans left. */
export const AUTH_ARROW_BACK =
  "transition-transform duration-200 ease-(--ease-swift-snappy) group-hover/button:-translate-x-1"
export const AUTH_LINK =
  "relative font-medium after:absolute after:-inset-x-1 after:-inset-y-2 text-foreground underline-offset-4 hover:underline"

/** Split screen for the signed-out pages: mascots left, form right. */
export function AuthShell({
  mascots,
  title,
  description,
  footer,
  children,
}: {
  mascots?: LoginMascotsProps
  title: ReactNode
  /** Omitted on login/register: no line under the title. */
  description?: ReactNode
  /** Below the form, e.g. "Don't have an account? Sign up". */
  footer?: ReactNode
  children: ReactNode
}) {
  const site = useQuery(siteQueries.status())
  return (
    // Titles, labels and brand are not content: only what a visitor typed or
    // may need to quote (inputs, error messages) can be selected.
    <div className="grid min-h-svh bg-background select-none lg:grid-cols-2 [&_[role=alert]]:select-text [&_input]:select-text">
      <aside className="hidden flex-col overflow-hidden bg-muted/50 lg:flex">
        <header className="flex items-center px-10 py-[26px]">
          <AppBrand />
        </header>
        <div className="flex flex-1 items-center justify-center px-10">
          <LoginMascots {...mascots} />
        </div>
        <footer className="px-10 py-6 text-xs text-muted-foreground tabular-nums">
          © {new Date().getFullYear()} MLTVRS
        </footer>
      </aside>
      <div className="flex min-h-svh flex-col">
        <header className="flex items-center justify-between px-4 py-4 md:px-10 md:py-[26px] lg:justify-end">
          <div className="lg:hidden">
            <AppBrand />
          </div>
          <ModeToggle />
        </header>
        <main className="flex flex-1 items-center justify-center p-6 md:p-10">
          <div className="auth-swap flex w-full max-w-sm flex-col gap-14">
            <header className="flex flex-col items-center gap-3 text-center">
              <h1 className="text-4xl font-bold tracking-[-0.8px]">{title}</h1>
              {description && (
                <p className="text-sm text-muted-foreground">{description}</p>
              )}
            </header>
            <div>{children}</div>
            {site.isError && (
              <p className="text-center text-xs text-destructive select-text">
                {errorMessage(site.error)}
              </p>
            )}
          </div>
        </main>
        <footer className="flex flex-col items-center gap-6 px-4 py-6 text-xs text-muted-foreground tabular-nums md:px-10">
          {footer && <p className="auth-swap-footer text-sm">{footer}</p>}
          <span className="lg:invisible">
            © {new Date().getFullYear()} MLTVRS
          </span>
        </footer>
      </div>
      <ConnectionIndicator />
      <AuthCaret />
    </div>
  )
}
