import { describe, expect, it } from "vitest"

import { pricingModelSchema } from "@/api/schemas/pricing"
import type { PricingCatalog } from "@/api/schemas/pricing"
import { statusSchema } from "@/api/schemas/site"

import {
  displayGroupRatio,
  formatUsd,
  groupRatioParts,
  modelPricing,
  parseBillingExpr,
  parseBillingExprFull,
  requestRuleText,
  tierConditionText,
} from "./pricing"

const usd = statusSchema.parse({
  quota_per_unit: 500_000,
  quota_display_type: "USD",
})

function model(fields: Record<string, unknown> = {}) {
  return pricingModelSchema.parse({
    model_name: "m",
    quota_type: 0,
    model_ratio: 1.5,
    model_price: 0,
    completion_ratio: 4,
    ...fields,
  })
}

describe("parseBillingExpr", () => {
  it("reads a single tier with per-1M prices", () => {
    expect(parseBillingExpr('tier("base", p * 2 + c * 10)')).toEqual([
      { name: "base", prices: { p: 2, c: 10 } },
    ])
  })

  it("accepts the coefficient on either side and a version prefix", () => {
    expect(parseBillingExpr('v1:tier("x", 3 * p + cr * 0.3)')).toEqual([
      { name: "x", prices: { p: 3, cr: 0.3 } },
    ])
  })

  it("reads a conditional tier chain", () => {
    const tiers = parseBillingExpr(
      'len <= 200000 ? tier("short", p * 1.25 + c * 10) : tier("long", p * 2.5 + c * 15)'
    )
    expect(tiers).toEqual([
      {
        name: "short",
        prices: { p: 1.25, c: 10 },
        condition: { variable: "len", op: "<=", value: 200_000 },
      },
      { name: "long", prices: { p: 2.5, c: 15 } },
    ])
  })

  it("reads a per-request price", () => {
    expect(parseBillingExpr('tier("req", fixed(0.04))')).toEqual([
      { name: "req", prices: {}, fixed: 0.04 },
    ])
  })

  it("applies constant factors to every price", () => {
    const [tier] = parseBillingExpr('(tier("x", p * 1 + c * 4)) * 0.5')!
    expect(tier!.prices).toEqual({ p: 0.5, c: 2 })
  })

  it("keeps request rules apart from the base prices", () => {
    expect(
      parseBillingExprFull(
        'tier("x", p * 1) * (param("service_tier") == "priority" ? 2 : 1)'
      )
    ).toEqual({
      tiers: [{ name: "x", prices: { p: 1 } }],
      rules: [
        {
          source: "param",
          key: "service_tier",
          op: "==",
          value: "priority",
          multiplier: 2,
        },
      ],
    })
  })

  it("returns null for anything it cannot break down", () => {
    expect(parseBillingExpr("")).toBeNull()
    expect(parseBillingExpr('tier("x", q * 1)')).toBeNull()
    expect(parseBillingExpr('tier("x", p * 1) + 1')).toBeNull()
    expect(parseBillingExpr("max(p, c)")).toBeNull()
    // A rule's "else" factor must be 1, or the base price would be wrong.
    expect(
      parseBillingExpr('tier("x", p * 1) * (param("a") == "b" ? 2 : 3)')
    ).toBeNull()
  })
})

describe("modelPricing", () => {
  it("converts legacy ratios to USD per 1M tokens", () => {
    const pricing = modelPricing(
      model({ cache_ratio: 0.1, create_cache_ratio: 1.25 }),
      usd
    )
    expect(pricing.kind).toBe("tokens")
    if (pricing.kind === "custom") return
    const prices = pricing.tiers[0]!.prices
    // 1.5 × 1e6 / 500,000 = $3 input; × 4 = $12 output.
    expect(prices.p).toBeCloseTo(3)
    expect(prices.c).toBeCloseTo(12)
    expect(prices.cr).toBeCloseTo(0.3)
    expect(prices.cc).toBeCloseTo(3.75)
  })

  it("assumes 500,000 quota per USD without a site setting", () => {
    const pricing = modelPricing(model())
    if (pricing.kind === "custom") throw new Error("unexpected")
    expect(pricing.tiers[0]!.prices.p).toBeCloseTo(3)
  })

  it("uses the per-request price for quota_type 1", () => {
    expect(modelPricing(model({ quota_type: 1, model_price: 0.02 }))).toEqual({
      kind: "request",
      tiers: [{ prices: {}, fixed: 0.02 }],
      rules: [],
    })
  })

  it("shows an unparsable expression verbatim", () => {
    expect(
      modelPricing(
        model({ billing_mode: "tiered_expr", billing_expr: "max(p, c)" })
      )
    ).toEqual({ kind: "custom", expression: "max(p, c)" })
  })

  it("classifies expression tiers by their unit", () => {
    const perRequest = modelPricing(
      model({
        billing_mode: "tiered_expr",
        billing_expr: 'tier("r", fixed(1))',
      })
    )
    expect(perRequest.kind).toBe("request")
  })
})

describe("group ratios", () => {
  const priced = model({ enable_groups: ["a", "b"] })

  it("shows the lowest ratio, or the chosen group's", () => {
    const ratios = { a: 1.2, b: 0.8 }
    expect(displayGroupRatio(priced, ratios)).toBe(0.8)
    expect(displayGroupRatio(priced, ratios, "a")).toBe(1.2)
    expect(displayGroupRatio(priced, ratios, "c")).toBe(0.8)
    expect(displayGroupRatio(priced, {})).toBe(1)
  })

  function catalog(
    group_ratio: Record<string, number>,
    base_group_ratio: Record<string, number>
  ): PricingCatalog {
    return {
      models: [],
      vendors: [],
      usable_group: {},
      supported_endpoint: {},
      group_ratio,
      base_group_ratio,
    }
  }

  it("splits the user's ratio into the group's own ratio and a discount", () => {
    expect(groupRatioParts(catalog({ g: 0.9 }, { g: 1 }), "g")).toEqual({
      base: 1,
      discount: 0.9,
      effective: 0.9,
    })
  })

  it("shows no discount when none applies or the base is unknown", () => {
    expect(
      groupRatioParts(catalog({ g: 1.5 }, { g: 1.5 }), "g").discount
    ).toBeNull()
    expect(groupRatioParts(catalog({ g: 0.9 }, {}), "g")).toEqual({
      base: 0.9,
      discount: null,
      effective: 0.9,
    })
    expect(
      groupRatioParts(catalog({ g: 0 }, { g: 0 }), "g").discount
    ).toBeNull()
  })
})

describe("display text", () => {
  it("describes tier conditions, negating the previous one for the last tier", () => {
    const tiers = parseBillingExpr(
      'len <= 200000 ? tier("a", p * 1) : tier("b", p * 2)'
    )!
    expect(tierConditionText(tiers, 0)).toBe("输入上下文 ≤ 200.00K tokens")
    expect(tierConditionText(tiers, 1)).toBe("输入上下文 > 200.00K tokens")
    expect(tierConditionText(tiers, 1, true)).toBe("上下文 > 200.00K")
    expect(
      tierConditionText(parseBillingExpr('tier("a", p * 1)')!, 0)
    ).toBeNull()
  })

  it("names request rules", () => {
    expect(
      requestRuleText({
        source: "param",
        key: "service_tier",
        op: "==",
        value: "priority",
        multiplier: 2,
      })
    ).toBe("Priority")
    expect(
      requestRuleText({
        source: "param",
        key: "service_tier",
        op: "==",
        value: "fast",
        multiplier: 2,
      })
    ).toBe("Fast")
    expect(
      requestRuleText({
        source: "header",
        key: "x-beta",
        op: "has",
        value: "1m",
        multiplier: 2,
      })
    ).toBe("请求头 x-beta 包含 1m")
  })

  it("formats USD prices in the site's currency", () => {
    expect(formatUsd(2.5, usd)).toBe("$2.500")
    expect(
      formatUsd(
        2.5,
        statusSchema.parse({
          quota_per_unit: 500_000,
          quota_display_type: "CNY",
          usd_exchange_rate: 7.2,
        })
      )
    ).toBe("¥\u202F18.000")
    expect(formatUsd(2.5)).toBe("$2.500")
  })
})
