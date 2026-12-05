import { keepPreviousData, queryOptions } from "@tanstack/react-query"

import { listAllKeyNames, listAllKeys, listKeys } from "@/api/keys"

/** Requested page size; the server's `page_size` in each response wins. */
export const KEYS_PAGE_SIZE = 10

const KEYS = ["keys"] as const

export const keyQueries = {
  /** Every key query: creating, editing or deleting a key refreshes them all. */
  all: () => KEYS,
  list: (page: number, pageSize = KEYS_PAGE_SIZE) =>
    queryOptions({
      queryKey: [...KEYS, "list", page, pageSize] as const,
      queryFn: ({ signal }) =>
        listKeys({ p: page, page_size: pageSize }, signal),
      placeholderData: keepPreviousData,
    }),
  /** Every key name on the account, for the usage filter. */
  names: () =>
    queryOptions({
      queryKey: [...KEYS, "names"] as const,
      queryFn: ({ signal }) => listAllKeyNames(signal),
      staleTime: 60_000,
    }),
  /** Every key on the account (the wallet's spend per key). */
  every: () =>
    queryOptions({
      queryKey: [...KEYS, "every"] as const,
      queryFn: ({ signal }) => listAllKeys(signal),
    }),
}
