import { z } from "zod"
import { ApiError } from "./errors"
import { apiClient } from "./request"
import { pageSchema, parseData } from "./schemas/common"
import {
  selfGrowthSchema,
  stripeQuoteSchema,
  topUpInfoSchema,
  topUpOrderSchema,
} from "./schemas/wallet"
import { queryString } from "./shared"
import { listOwnLogs } from "./usage"

export async function getTopUpInfo(signal?: AbortSignal) {
  return parseData(
    topUpInfoSchema,
    await apiClient.request("/api/user/topup/info", { signal }),
    "充值信息"
  )
}

export async function getStripeQuote(amount: number) {
  return parseData(
    stripeQuoteSchema,
    await apiClient.request("/api/user/stripe/amount", {
      method: "POST",
      body: { amount },
      // The subtotal, fee and currency sit beside `data` in the envelope.
      envelope: true,
    }),
    "Stripe 报价"
  )
}

export async function createStripeCheckout(amount: number) {
  const result = parseData(
    z.object({ pay_link: z.url({ protocol: /^https$/ }) }),
    await apiClient.request("/api/user/stripe/pay", {
      method: "POST",
      body: { amount, payment_method: "stripe" },
    }),
    "Stripe 收银台"
  )
  return result.pay_link
}

export async function getRecentTopUpOrders(signal?: AbortSignal) {
  const page = parseData(
    pageSchema(topUpOrderSchema),
    await apiClient.request("/api/user/topup/self?p=1&page_size=10", {
      signal,
    }),
    "充值订单"
  )
  return page.items
}

/**
 * Redeems a code into this account's balance; resolves to the quota credited.
 * The server answers every failure with one generic message on purpose, so
 * an invalid, used or expired code cannot be told apart.
 */
export async function redeemCode(code: string) {
  const key = code.trim()
  if (!key) throw new ApiError("请输入兑换码。", 400, "EMPTY_REDEMPTION_CODE")
  return parseData(
    z.number().finite(),
    await apiClient.request("/api/user/topup", {
      method: "POST",
      body: { key },
    }),
    "兑换结果"
  )
}

/**
 * Growth value, effective VIP level and one page of growth records. The
 * server keeps the total itself, including admin adjustments.
 */
export async function getSelfGrowth(
  page: number,
  pageSize: number,
  signal?: AbortSignal
) {
  return parseData(
    selfGrowthSchema,
    await apiClient.request(
      `/api/user/self/growth${queryString({ p: page, page_size: pageSize })}`,
      { signal }
    ),
    "成长值"
  )
}

export interface BalanceLogFilters {
  p: number
  page_size: number
  /** Log type; 0 = every type. */
  type: number
}

/**
 * Balance-moving records of every type (type 0 = no filter). Without a start
 * the server returns its maximum log range (`log_max_range_days`) up to now.
 */
export async function listBalanceLogs(
  filters: BalanceLogFilters,
  signal?: AbortSignal
) {
  return listOwnLogs({ ...filters }, signal)
}
