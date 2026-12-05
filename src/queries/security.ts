import { queryOptions } from "@tanstack/react-query"

import { getLoginSessions, getTwoFAStatus } from "@/api/security"

const SECURITY = ["security"] as const

export const securityQueries = {
  all: () => SECURITY,
  sessions: () =>
    queryOptions({
      queryKey: [...SECURITY, "sessions"] as const,
      queryFn: ({ signal }) => getLoginSessions(signal),
    }),
  twoFA: () =>
    queryOptions({
      queryKey: [...SECURITY, "two-fa"] as const,
      queryFn: ({ signal }) => getTwoFAStatus(signal),
    }),
}
