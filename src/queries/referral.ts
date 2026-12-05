import { keepPreviousData, queryOptions } from "@tanstack/react-query"

import {
  getAffCode,
  getReferralPermissions,
  listAllRebates,
  listInvitees,
} from "@/api/referral"
import { isAwaitingCredit } from "@/domain/referral"

const REFERRAL = ["referral"] as const

export const referralQueries = {
  /** One prefix, so the page refresh reloads all referral data. */
  all: () => REFERRAL,
  permissions: () =>
    queryOptions({
      queryKey: [...REFERRAL, "permissions"] as const,
      queryFn: ({ signal }) => getReferralPermissions(signal),
    }),
  /** Generates a code on the server when the account has none, so only enable it then. */
  affCode: () =>
    queryOptions({
      queryKey: [...REFERRAL, "aff-code"] as const,
      queryFn: ({ signal }) => getAffCode(signal),
      staleTime: Infinity,
    }),
  invitees: (page: number, pageSize: number) =>
    queryOptions({
      queryKey: [...REFERRAL, "invitees", page, pageSize] as const,
      queryFn: ({ signal }) => listInvitees(page, pageSize, signal),
      placeholderData: keepPreviousData,
    }),
  /** Every referral earning (rewards and rebates), polled each minute while one awaits credit. */
  rebates: () =>
    queryOptions({
      queryKey: [...REFERRAL, "rebates"] as const,
      queryFn: ({ signal }) => listAllRebates(signal),
      refetchInterval: (query) =>
        query.state.data?.items.some(isAwaitingCredit) ? 60_000 : false,
    }),
}
