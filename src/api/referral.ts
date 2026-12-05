import { z } from "zod"
import { apiClient } from "./request"
import { pageSchema, parseData } from "./schemas/common"
import {
  referralInviteeSchema,
  referralPermissionsSchema,
  referralRebateSchema,
  type ReferralRebate,
} from "./schemas/referral"
import { queryString } from "./shared"

export async function getReferralPermissions(signal?: AbortSignal) {
  return parseData(
    referralPermissionsSchema,
    await apiClient.request("/api/user/referral/permissions", { signal }),
    "邀请权限"
  )
}

/** Returns the user's affiliate code, generating one if the account has none. */
export async function getAffCode(signal?: AbortSignal) {
  return parseData(
    z.string().min(1),
    await apiClient.request("/api/user/aff", { signal }),
    "邀请码"
  )
}

export async function listInvitees(
  page: number,
  pageSize: number,
  signal?: AbortSignal
) {
  return parseData(
    pageSchema(referralInviteeSchema),
    await apiClient.request(
      `/api/user/referral/invitees${queryString({ p: page, page_size: pageSize })}`,
      { signal }
    ),
    "邀请名单"
  )
}

export async function listRebates(
  page: number,
  pageSize: number,
  signal?: AbortSignal
) {
  return parseData(
    pageSchema(referralRebateSchema),
    await apiClient.request(
      `/api/user/referral/rebates${queryString({ p: page, page_size: pageSize })}`,
      { signal }
    ),
    "邀请收益"
  )
}

/** Scanned in full so the record card can filter by type locally (no server filter). */
const REBATE_PAGE_SIZE = 100
const REBATE_MAX_PAGES = 20

export interface RebateList {
  items: ReferralRebate[]
  total: number
  /** False when the safety limit stopped paging before the last record. */
  complete: boolean
}

export async function listAllRebates(
  signal?: AbortSignal
): Promise<RebateList> {
  const items: ReferralRebate[] = []
  for (let p = 1; p <= REBATE_MAX_PAGES; p++) {
    const page = await listRebates(p, REBATE_PAGE_SIZE, signal)
    items.push(...page.items)
    if (page.items.length < REBATE_PAGE_SIZE || items.length >= page.total)
      return { items, total: page.total, complete: true }
  }
  return { items, total: items.length, complete: false }
}
