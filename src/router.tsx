import { useEffect } from "react"
import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import {
  createBrowserRouter,
  matchRoutes,
  Navigate,
  Outlet,
  useLocation,
} from "react-router"

import { FullScreenSpinner } from "@/components/full-screen-spinner"
import { LoginProgress } from "@/components/login-progress"
import { useAuth } from "@/hooks/use-auth"
import { AppLayout } from "@/layouts/app-layout"
import {
  useLoginProgressCovered,
  useLoginProgressRun,
} from "@/lib/login-progress"
import { safeNextPath, useRouteTitle, type RouteHandle } from "@/lib/navigation"
import { bindRouter, useTargetPath } from "@/lib/route-target"
import { prefetchRoute } from "@/pages/prefetch"

const APP_NAME = "MLTVRS"

function RootLayout() {
  const title = useRouteTitle()
  // Scroll as soon as a navigation starts, so the skeleton shows from the top.
  const pathname = useTargetPath()

  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
  }, [title])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <>
      <Outlet />
      {/* Covers the redirect after a sign-in; lives here to outlast it. Last
          in the DOM: it paints over the pages on either side. */}
      <LoginProgress />
    </>
  )
}

function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  useEffect(() => {
    if (status === "authenticated") return preloadPages()
  }, [status])

  if (status === "loading") return <FullScreenSpinner />
  if (status !== "authenticated") {
    const next = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  return <Outlet />
}

function GuestOnly() {
  const { status } = useAuth()
  const location = useLocation()
  const queryClient = useQueryClient()
  const entering = useLoginProgressRun() !== 0
  const covered = useLoginProgressCovered()

  const signedIn = status === "authenticated"
  const next =
    safeNextPath(new URLSearchParams(location.search).get("next")) ??
    "/dashboard"
  // After a sign-in made here the progress screen fades in over this page.
  // The redirect waits the third of a second that takes, or the console
  // would show through the screen; the destination loads in the meantime,
  // so the wait costs nothing.
  const holding = signedIn && entering && !covered
  useEffect(() => {
    if (holding) warmRoute(queryClient, next)
  }, [holding, next, queryClient])

  if (status === "loading") return <FullScreenSpinner />
  // The page then stays under the screen until the destination commits.
  // Both children keep their slot, so it is never remounted on the way.
  return (
    <>
      {signedIn && !holding && <Navigate to={next} replace />}
      {(!signedIn || entering) && <Outlet />}
    </>
  )
}

type PageModule = { default: React.ComponentType }

/** Every lazy page, so the shell can warm the chunks before they are needed. */
const pageLoaders: Array<() => Promise<PageModule>> = []

const page = (load: () => Promise<PageModule>) => {
  pageLoaders.push(load)
  return { lazy: async () => ({ Component: (await load()).default }) }
}

/** Loads a page's chunk and its first data ahead of navigating to it. */
function warmRoute(queryClient: QueryClient, to: string): void {
  const { pathname } = new URL(to, window.location.origin)
  for (const { route } of matchRoutes(router.routes, pathname) ?? []) {
    if (typeof route.lazy === "function") {
      void route.lazy().catch(() => undefined)
    }
  }
  prefetchRoute(queryClient, pathname)
}

/**
 * Fetch all page chunks while the browser is idle, so a later navigation does
 * not wait on the network. The module cache makes repeat imports free.
 */
function preloadPages(): () => void {
  const run = () => {
    for (const load of pageLoaders) void load().catch(() => undefined)
  }
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 2000 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(run, 300)
  return () => window.clearTimeout(id)
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    hydrateFallbackElement: <FullScreenSpinner />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: "/login", ...page(() => import("@/pages/login")) },
          {
            path: "/register",
            handle: { title: "注册" } satisfies RouteHandle,
            ...page(() => import("@/pages/auth/register")),
          },
          {
            path: "/forgot-password",
            handle: { title: "忘记密码" } satisfies RouteHandle,
            ...page(() => import("@/pages/auth/forgot-password")),
          },
        ],
      },
      {
        // The backend's reset mail links here; it works signed in or out.
        path: "/user/reset",
        handle: { title: "重置密码" } satisfies RouteHandle,
        ...page(() => import("@/pages/auth/reset-password")),
      },
      { path: "/", element: <Navigate to="/dashboard" replace /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              {
                path: "/dashboard",
                handle: { title: "总览" } satisfies RouteHandle,
                ...page(() => import("@/pages/dashboard")),
              },
              {
                path: "/keys",
                handle: { title: "API 密钥" } satisfies RouteHandle,
                ...page(() => import("@/pages/keys")),
              },
              {
                path: "/models",
                handle: { title: "模型列表" } satisfies RouteHandle,
                ...page(() => import("@/pages/models")),
              },
              {
                path: "/usage",
                handle: { title: "用量记录" } satisfies RouteHandle,
                ...page(() => import("@/pages/usage")),
              },
              {
                path: "/wallet",
                handle: { title: "我的钱包" } satisfies RouteHandle,
                ...page(() => import("@/pages/wallet")),
              },
              {
                path: "/referral",
                handle: { title: "邀请返利" } satisfies RouteHandle,
                ...page(() => import("@/pages/referral")),
              },
              {
                path: "/profile",
                handle: { title: "个人资料" } satisfies RouteHandle,
                ...page(() => import("@/pages/profile")),
              },
              {
                path: "/security",
                handle: { title: "安全设置" } satisfies RouteHandle,
                ...page(() => import("@/pages/security")),
              },
            ],
          },
        ],
      },
      {
        path: "*",
        handle: { title: "页面未找到" } satisfies RouteHandle,
        ...page(() => import("@/pages/not-found")),
      },
    ],
  },
])

bindRouter(router)
