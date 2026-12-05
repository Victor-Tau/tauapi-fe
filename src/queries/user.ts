import { queryOptions } from "@tanstack/react-query"

import { getSelf, getSelfGroups, getUserModels } from "@/api/user"

const USER = ["user"] as const

export const userQueries = {
  all: () => USER,
  self: () =>
    queryOptions({
      queryKey: [...USER, "self"] as const,
      queryFn: ({ signal }) => getSelf(signal),
    }),
  /** Groups a key may target (the account's own pricing group is left out). */
  groups: () =>
    queryOptions({
      queryKey: [...USER, "groups"] as const,
      queryFn: ({ signal }) => getSelfGroups(signal),
      staleTime: 5 * 60_000,
    }),
  models: () =>
    queryOptions({
      queryKey: [...USER, "models"] as const,
      queryFn: ({ signal }) => getUserModels(undefined, signal),
      staleTime: 5 * 60_000,
    }),
}
