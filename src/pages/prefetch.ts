import type { QueryClient } from "@tanstack/react-query"

import { keyQueries } from "@/queries/keys"
import { pricingQueries } from "@/queries/pricing"
import { referralQueries } from "@/queries/referral"
import { securityQueries } from "@/queries/security"
import { siteQueries } from "@/queries/site"
import { LOGS_PAGE_SIZE, usageQueries } from "@/queries/usage"
import { userQueries } from "@/queries/user"
import {
  BALANCE_PAGE_SIZE,
  GROWTH_PREVIEW_ROWS,
  walletQueries,
} from "@/queries/wallet"
import { minuteAnchor, resolvePreset, resolveRange } from "@/utils/time-range"

import { DEFAULT_RANGE, usageFilters } from "./usage/search"

/**
 * What each page reads first, fetched when the user shows intent to open it
 * (pointer rests on its link, keyboard focus, press). The page then usually
 * renders with data instead of skeletons, because it asks for the very same
 * query keys: page 1, default filters, ranges pinned to the minute.
 *
 * Only cheap reads (one request each) are listed. Full scans (period token
 * totals, the token trend, the activity heatmap) and reads that wait on
 * another response stay with the page. Data still fresh in the cache
 * (30 s by default) is not fetched again.
 */
const ROUTE_DATA: Record<string, (client: QueryClient) => void> = {
  "/dashboard": (client) => {
    void client.prefetchQuery(userQueries.self())
    void client.prefetchQuery(siteQueries.status())
    void client.prefetchQuery(keyQueries.list(1))
  },
  "/keys": (client) => {
    void client.prefetchQuery(keyQueries.list(1))
    void client.prefetchQuery(siteQueries.status())
    void client.prefetchQuery(userQueries.groups())
    void client.prefetchQuery(pricingQueries.catalog())
  },
  "/models": (client) => {
    void client.prefetchQuery(siteQueries.status())
    void client.prefetchQuery(userQueries.self())
    void client.prefetchQuery(userQueries.models())
    void client.prefetchQuery(pricingQueries.catalog())
    void client.prefetchQuery(pricingQueries.perf())
  },
  "/usage": (client) => {
    const bounds = resolveRange(DEFAULT_RANGE, minuteAnchor())!
    const filters = usageFilters({ model: "", key: "" }, bounds)
    void client.prefetchQuery(siteQueries.status())
    void client.prefetchQuery(userQueries.models())
    void client.prefetchQuery(keyQueries.names())
    void client.prefetchQuery(usageQueries.stat(filters))
    void client.prefetchQuery(
      usageQueries.logs({ ...filters, p: 1, page_size: LOGS_PAGE_SIZE })
    )
  },
  "/wallet": (client) => {
    void client.prefetchQuery(userQueries.self())
    void client.prefetchQuery(siteQueries.status())
    void client.prefetchQuery(walletQueries.topUpInfo())
    void client.prefetchQuery(keyQueries.every())
    void client.prefetchQuery(
      usageQueries.stat(resolvePreset("today", minuteAnchor()))
    )
    void client.prefetchQuery(walletQueries.growth(1, GROWTH_PREVIEW_ROWS))
    void client.prefetchQuery(
      walletQueries.balanceLogs({ p: 1, page_size: BALANCE_PAGE_SIZE, type: 0 })
    )
  },
  "/referral": (client) => {
    void client.prefetchQuery(referralQueries.permissions())
    void client.prefetchQuery(userQueries.self())
    void client.prefetchQuery(siteQueries.status())
  },
  "/profile": (client) => {
    void client.prefetchQuery(userQueries.self())
    void client.prefetchQuery(siteQueries.status())
  },
  "/security": (client) => {
    void client.prefetchQuery(userQueries.self())
    void client.prefetchQuery(securityQueries.sessions())
    void client.prefetchQuery(securityQueries.twoFA())
  },
}

export function prefetchRoute(client: QueryClient, path: string): void {
  ROUTE_DATA[path]?.(client)
}
