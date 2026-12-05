import { describe, expect, it } from "vitest"

import { statusSchema } from "@/api/schemas/site"

import {
  accountTier,
  DEFAULT_VIP_TIERS,
  growthWindowDays,
  rebateText,
  splitGroup,
  vipProgress,
  vipTiers,
} from "./vip"

const tier = (level: number) => DEFAULT_VIP_TIERS[level]!

describe("vipTiers", () => {
  it("uses the built-in table until the site publishes its own", () => {
    expect(vipTiers(undefined)).toBe(DEFAULT_VIP_TIERS)
    expect(vipTiers(statusSchema.parse({ vip_tiers: [] }))).toBe(
      DEFAULT_VIP_TIERS
    )
  })

  it("maps and orders the site's tiers", () => {
    const config = statusSchema.parse({
      vip_tiers: [
        {
          level: 1,
          key: "VIP1",
          name: "B",
          min_amount: 100,
          topup_ratio: 0.95,
        },
        { level: 0, key: "VIP0", name: "A", min_amount: 0, topup_ratio: 1 },
      ],
      growth_window_days: 180,
    })
    expect(vipTiers(config)).toEqual([
      { level: 0, key: "VIP0", name: "A", minAmount: 0, ratio: 1 },
      { level: 1, key: "VIP1", name: "B", minAmount: 100, ratio: 0.95 },
    ])
    expect(growthWindowDays(config)).toBe(180)
    expect(growthWindowDays(undefined)).toBe(365)
  })

  it("falls back to the built-in table when the site's tiers are malformed", () => {
    const config = statusSchema.parse({ vip_tiers: [{ level: "x" }] })
    expect(vipTiers(config)).toBe(DEFAULT_VIP_TIERS)
  })
})

describe("splitGroup", () => {
  it("reads a level and an optional offer", () => {
    expect(splitGroup("VIP2")).toEqual({ level: 2, special: undefined })
    expect(splitGroup("vip0-大学生优惠")).toEqual({
      level: 0,
      special: "大学生优惠",
    })
    expect(splitGroup("VIP3 — 企业")).toEqual({ level: 3, special: "企业" })
  })

  it("treats legacy default as level 0 and other names as custom groups", () => {
    expect(splitGroup("default")).toEqual({ level: 0, special: undefined })
    expect(splitGroup("svip")).toEqual({ level: undefined, special: "svip" })
    expect(splitGroup(" ")).toEqual({ level: undefined, special: undefined })
  })
})

describe("accountTier", () => {
  it("prefers the server's effective level over the group name", () => {
    expect(
      accountTier({ group: "VIP1", vip_level: 3 }, DEFAULT_VIP_TIERS)
    ).toBe(tier(3))
  })

  it("has no tier for an admin-managed group (vip_level null)", () => {
    expect(
      accountTier({ group: "VIP1", vip_level: null }, DEFAULT_VIP_TIERS)
    ).toBeUndefined()
  })

  it("parses the group name until the profile (with vip_level) loads", () => {
    expect(accountTier({ group: "VIP2-大学生优惠" }, DEFAULT_VIP_TIERS)).toBe(
      tier(2)
    )
    expect(accountTier(undefined, DEFAULT_VIP_TIERS)).toBeUndefined()
  })
})

describe("vipProgress", () => {
  it("measures the way to the next tier", () => {
    // VIP1 starts at 500, VIP2 at 2,000.
    expect(vipProgress(tier(1), DEFAULT_VIP_TIERS, 1_250)).toMatchObject({
      next: tier(2),
      remaining: 750,
      fraction: 0.625,
    })
  })

  it("starts from zero without a growth value", () => {
    expect(vipProgress(tier(1), DEFAULT_VIP_TIERS, undefined)).toMatchObject({
      remaining: 2_000,
      fraction: 0,
    })
  })

  it("clamps past the threshold and is complete at the top tier", () => {
    expect(vipProgress(tier(1), DEFAULT_VIP_TIERS, 9_999)).toMatchObject({
      remaining: 0,
      fraction: 1,
    })
    expect(vipProgress(tier(5), DEFAULT_VIP_TIERS, 0)).toMatchObject({
      next: undefined,
      remaining: 0,
      fraction: 1,
    })
  })
})

describe("rebateText", () => {
  it("shows the top-up discount as a percentage", () => {
    expect(rebateText(tier(0))).toBe("0%")
    expect(rebateText(tier(2))).toBe("3%")
    expect(rebateText({ ...tier(2), ratio: 0.925 })).toBe("7.5%")
  })
})
