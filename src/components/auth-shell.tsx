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
// A full-width mark (！？) that ends a centred or right-aligned line. Its ink
// sits in the left half of its square, so the empty right half is pulled in;
// otherwise the line looks shifted left of the edge or axis it is set on.
// The line must not wrap (`whitespace-nowrap`): it is narrower than its text.
export const AUTH_PUNCT_END = "-mr-[0.5em]"
// Trailing control of an `AUTH_INPUT_GROUP`: its glyph ends on the field's
// right edge, the one the underline, links and buttons share. Its hover
// shape may reach past that edge.
export const AUTH_ADDON_ICON = "pr-0 has-[>button]:-mr-1.5"
/** The same for a text button with `px-3`. */
export const AUTH_ADDON_TEXT = "pr-0 has-[>button]:-mr-3"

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
      {/* Split screen: the four corner bars (brand, theme toggle, copyright,
          footer link) are one height. Each pair then shares a centre line,
          and the mascots and the form both sit on the page's middle. */}
      <aside className="hidden flex-col overflow-hidden bg-muted/50 lg:flex">
        <header className="flex h-[94px] items-center px-10">
          <AppBrand />
        </header>
        <div className="flex flex-1 items-center justify-center px-10">
          <LoginMascots {...mascots} />
        </div>
        <footer className="flex h-[94px] items-center px-10 text-xs text-muted-foreground tabular-nums">
          © {new Date().getFullYear()} MLTVRS
        </footer>
      </aside>
      <div className="flex min-h-svh flex-col">
        <header className="flex items-center justify-between px-4 py-4 md:px-10 md:py-[26px] lg:h-[94px] lg:justify-end lg:py-0">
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
        {/* Split screen: the copyright is in the left bar. */}
        <footer className="flex flex-col items-center justify-center gap-6 px-4 py-6 text-xs text-muted-foreground tabular-nums md:px-10 lg:h-[94px] lg:py-0">
          {footer && <p className="auth-swap-footer text-sm">{footer}</p>}
          <span className="lg:hidden">© {new Date().getFullYear()} MLTVRS</span>
        </footer>
      </div>
      <ConnectionIndicator />
      <AuthCaret />
    </div>
  )
}
