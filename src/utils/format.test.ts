import { describe, expect, it } from "vitest"

import { statusSchema } from "@/api/schemas/site"

import {
  formatDecimal,
  formatMoney,
  formatMs,
  formatNumber,
  formatQuota,
  formatSeconds,
  formatTokens,
  formatUnitPrice,
  quotaAmount,
  quotaDisplay,
  quotaToUsd,
} from "./format"

const site = (fields: Record<string, unknown>) =>
  statusSchema.parse({ quota_per_unit: 500_000, ...fields })

describe("numbers", () => {
  it("keeps exactly 3 decimals, with <0.001 for tiny non-zero values", () => {
    expect(formatDecimal(1.23456)).toBe("1.235")
    expect(formatDecimal(0)).toBe("0.000")
    expect(formatDecimal(0.0004)).toBe("<0.001")
    expect(formatDecimal(-0.0004)).toBe("−<0.001")
    expect(formatDecimal(null)).toBe("—")
    expect(formatDecimal(Number.NaN)).toBe("—")
  })

  it("keeps counts whole", () => {
    expect(formatNumber(1_234_567)).toBe("1234567")
    expect(formatNumber(1.5)).toBe("1.500")
  })

  it("abbreviates tokens with K, M and B", () => {
    expect(formatTokens(999)).toBe("999")
    expect(formatTokens(66_538)).toBe("66.54K")
    expect(formatTokens(875_512_000)).toBe("875.51M")
    expect(formatTokens(5_842_440_000)).toBe("5.84B")
    expect(formatTokens(1_234, 1)).toBe("1.2K")
  })
})

describe("quota", () => {
  it("converts to the site's display currency", () => {
    expect(formatQuota(1_000_000, site({ quota_display_type: "USD" }))).toBe(
      "$2.000"
    )
    expect(
      formatQuota(
        1_000_000,
        site({ quota_display_type: "CNY", usd_exchange_rate: 7.3 })
      )
    ).toBe("¥\u202F14.600")
    expect(
      formatQuota(
        1_000_000,
        site({
          quota_display_type: "CUSTOM",
          custom_currency_symbol: "HK$",
          custom_currency_exchange_rate: 7.8,
        })
      )
    ).toBe("HK$ 15.600")
  })

  it("shows raw quota when the currency setting is unusable", () => {
    // CNY without an exchange rate, or TOKENS: never a guessed conversion.
    expect(formatQuota(1_000_000, site({ quota_display_type: "CNY" }))).toBe(
      "1000000 quota"
    )
    expect(formatQuota(1_000_000, site({ quota_display_type: "TOKENS" }))).toBe(
      "1000000 quota"
    )
    expect(formatQuota(1_000_000)).toBe("1000000 quota")
    expect(
      quotaDisplay(undefined, site({ quota_display_type: "USD" }))
    ).toEqual({ value: "—", unit: "USD" })
  })

  it("converts to USD only with a known rate", () => {
    expect(quotaToUsd(250_000, site({}))).toBe(0.5)
    expect(quotaToUsd(250_000)).toBeNull()
  })
})

describe("money", () => {
  it("keeps up to 4 decimals without trailing zeros", () => {
    expect(formatMoney(2.5)).toBe("$2.5")
    expect(formatMoney(0)).toBe("$0")
    expect(formatMoney(0.00003)).toBe("<$0.0001")
    expect(
      formatMoney(
        2.5,
        site({ quota_display_type: "CNY", usd_exchange_rate: 7 })
      )
    ).toBe("¥\u202F17.5")
    expect(formatUnitPrice(2)).toBe("$2 / 1M Token")
  })
})

describe("durations", () => {
  it("formats latency and durations", () => {
    expect(formatMs(525)).toBe("525 ms")
    expect(formatMs(2_960)).toBe("2.960 s")
    expect(formatSeconds(95)).toBe("95 s")
    expect(formatSeconds(141)).toBe("2.35 min")
  })
})

describe("quotaAmount", () => {
  it("returns the unformatted amount in the display currency", () => {
    expect(
      quotaAmount(
        1_000_000,
        site({ quota_display_type: "CNY", usd_exchange_rate: 7.3 })
      )
    ).toEqual({ amount: 14.6, unit: "CNY" })
    expect(quotaAmount(1_234, site({ quota_display_type: "TOKENS" }))).toEqual({
      amount: 1_234,
      unit: "quota",
    })
    expect(quotaAmount(undefined, site({ quota_display_type: "USD" }))).toEqual(
      { amount: null, unit: "USD" }
    )
  })
})
