import type { ReferralRebate } from "@/api/schemas/referral"

/** Cancelled before credit (e.g. the invited user was deleted). Checked before credited_at. */
export function isCancelled(row: ReferralRebate): boolean {
  return (row.cancelled_at ?? 0) > 0
}

/** Not cancelled, not credited yet and not blocked on an exchange rate. */
export function isAwaitingCredit(row: ReferralRebate): boolean {
  return (
    !isCancelled(row) &&
    row.credited_at <= 0 &&
    row.exchange_rate_pending !== true &&
    row.rebate_quota > 0
  )
}
