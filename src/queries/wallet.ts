import { keepPreviousData, queryOptions } from "@tanstack/react-query"

import {
  getRecentTopUpOrders,
  getSelfGrowth,
  getTopUpInfo,
  listBalanceLogs,
  type BalanceLogFilters,
} from "@/api/wallet"

/** Rows of the bill (balance log) per page. */
export const BALANCE_PAGE_SIZE = 10
/** Rows previewed under "成长值记录" on the VIP card; the rest open in a dialog. */
export const GROWTH_PREVIEW_ROWS = 3

const WALLET = ["wallet"] as const
const GROWTH = [...WALLET, "growth"] as const
const BALANCE_LOGS = [...WALLET, "balance-logs"] as const

export const walletQueries = {
  all: () => WALLET,
  topUpInfo: () =>
    queryOptions({
      queryKey: [...WALLET, "topup-info"] as const,
      queryFn: ({ signal }) => getTopUpInfo(signal),
      staleTime: 5 * 60_000,
    }),
  /** The latest top-up orders (the Stripe ones are listed on the wallet). */
  orders: () =>
    queryOptions({
      queryKey: [...WALLET, "orders"] as const,
      queryFn: ({ signal }) => getRecentTopUpOrders(signal),
    }),
  /** Every page of growth records (a top-up or redemption changes them). */
  growthAll: () => GROWTH,
  /** Growth value, effective level and one page of growth records (server-side). */
  growth: (page: number, pageSize: number) =>
    queryOptions({
      queryKey: [...GROWTH, page, pageSize] as const,
      queryFn: ({ signal }) => getSelfGrowth(page, pageSize, signal),
      placeholderData: keepPreviousData,
      staleTime: 60_000,
    }),
  balanceLogsAll: () => BALANCE_LOGS,
  balanceLogs: (filters: BalanceLogFilters) =>
    queryOptions({
      queryKey: [...BALANCE_LOGS, filters] as const,
      queryFn: ({ signal }) => listBalanceLogs(filters, signal),
      placeholderData: keepPreviousData,
    }),
}
