import { hashKey, QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"

import { parseSearch } from "@/hooks/use-search-state"
import { keyQueries } from "@/queries/keys"
import { usageQueries } from "@/queries/usage"
import { BALANCE_PAGE_SIZE, walletQueries } from "@/queries/wallet"
import { minuteAnchor, resolvePreset, resolveRange } from "@/utils/time-range"

import { prefetchRoute } from "./prefetch"
import { USAGE_SEARCH, usageFilters } from "./usage/search"

/** Query keys a route prefetch asks for (nothing is fetched). */
function prefetchedKeys(path: string): string[] {
  const client = new QueryClient()
  const spy = vi
    .spyOn(client, "prefetchQuery")
    .mockResolvedValue(undefined as never)
  prefetchRoute(client, path)
  return spy.mock.calls.map(([options]) => hashKey(options.queryKey))
}

afterEach(() => {
  vi.useRealTimers()
})

describe("route prefetch", () => {
  it("asks for exactly what the usage page reads at its default URL", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-05T10:30:15+08:00"))
    const keys = prefetchedKeys("/usage")

    // A moment later, within the same minute, the page mounts on /usage.
    vi.setSystemTime(new Date("2026-12-05T10:30:52+08:00"))
    const search = parseSearch(USAGE_SEARCH, new URLSearchParams())
    const bounds = resolveRange(search.range, minuteAnchor())!
    const filters = usageFilters(search, bounds)
    const page = [
      usageQueries.stat(filters).queryKey,
      usageQueries.logs({ ...filters, p: search.page, page_size: search.size })
        .queryKey,
    ].map(hashKey)

    expect(keys).toEqual(expect.arrayContaining(page))
  })

  it("asks for the wallet's first page of bills and today's spend", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-05T23:59:01+08:00"))
    const keys = prefetchedKeys("/wallet")

    expect(keys).toEqual(
      expect.arrayContaining(
        [
          walletQueries.balanceLogs({
            p: 1,
            page_size: BALANCE_PAGE_SIZE,
            type: 0,
          }).queryKey,
          usageQueries.stat(resolvePreset("today", minuteAnchor())).queryKey,
        ].map(hashKey)
      )
    )
  })

  it("never runs the full-scan queries speculatively", () => {
    for (const path of ["/dashboard", "/usage", "/wallet", "/profile"]) {
      for (const key of prefetchedKeys(path)) {
        expect(key).not.toMatch(/"totals"|"trend"|"daily-tokens"/)
      }
    }
  })

  it("does nothing for unknown paths", () => {
    expect(prefetchedKeys("/nowhere")).toEqual([])
    expect(prefetchedKeys("/keys")).toContain(hashKey(keyQueries.list(1).queryKey))
  })
})
