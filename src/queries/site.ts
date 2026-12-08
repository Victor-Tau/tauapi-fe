import { queryOptions } from "@tanstack/react-query"

import { getNotice, getStatus } from "@/api/site"

/**
 * Query factories (TanStack Query v5 `queryOptions`): each one carries its
 * key, fetcher and cache policy, so components call `useQuery(x())`, route
 * prefetches call `prefetchQuery(x())`, and `setQueryData(x().queryKey, …)`
 * is fully typed. `all()` is the prefix to invalidate a whole domain.
 */
const SITE = ["site"] as const

export const siteQueries = {
  /** Public data: the only prefix kept when the signed-in identity changes. */
  all: () => SITE,
  status: () =>
    queryOptions({
      queryKey: [...SITE, "status"] as const,
      queryFn: ({ signal }) => getStatus(signal),
      staleTime: 5 * 60_000,
    }),
  notice: () =>
    queryOptions({
      queryKey: [...SITE, "notice"] as const,
      queryFn: ({ signal }) => getNotice(signal),
      staleTime: 5 * 60_000,
    }),
}
