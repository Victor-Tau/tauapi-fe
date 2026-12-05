import { QueryClient } from "@tanstack/react-query"

import { ApiError } from "@/api/errors"
import { apiClient } from "@/api/request"

import { siteQueries } from "./site"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Also the freshness window of route prefetches (pages/prefetch.ts):
      // data fetched on hover is reused by the page that mounts right after.
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Only transport-level failures are worth repeating, and only once.
      retry: (failureCount, error) =>
        failureCount < 1 && error instanceof ApiError && error.retriable,
    },
    mutations: { retry: false },
  },
})

// Private data must never survive a change of identity. Only the public site
// configuration is kept.
apiClient.onIdentityChange(() => {
  void queryClient.cancelQueries()
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== siteQueries.all()[0],
  })
})
