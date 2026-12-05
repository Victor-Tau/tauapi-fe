import { describe, expect, it } from "vitest"

import { tokenSchema } from "@/api/schemas/keys"
import { statusSchema } from "@/api/schemas/site"

import {
  dailyAverage,
  formatQuotaPrecise,
  keySpend,
  recentDays,
  runwayText,
} from "./wallet"

describe("recentDays", () => {
  it("is a week unless the server's log range is shorter", () => {
    expect(recentDays(undefined)).toBe(7)
    expect(recentDays(0)).toBe(7)
    expect(recentDays(30)).toBe(7)
    expect(recentDays(3)).toBe(3)
    expect(recentDays(0.5)).toBe(1)
  })
})

describe("dailyAverage", () => {
  it("divides by the days covered", () => {
    expect(
      dailyAverage(100, { start_timestamp: 0, end_timestamp: 2 * 86_400 })
    ).toBe(50)
  })

  it("counts at least one hour, so a fresh day does not explode the average", () => {
    expect(dailyAverage(10, { start_timestamp: 0, end_timestamp: 60 })).toBe(
      240
    )
  })
})

describe("runwayText", () => {
  it("describes how long the balance lasts", () => {
    expect(runwayText(undefined, 1)).toBe("—")
    expect(runwayText(0, 1)).toBe("余额已用尽")
    expect(runwayText(100, 0)).toBe("近期无消费")
    expect(runwayText(10, 20)).toBe("不足 1 天")
    expect(runwayText(109, 10)).toBe("约 10 天")
    expect(runwayText(4_000, 10)).toBe("超过 1 年")
  })
})

describe("formatQuotaPrecise", () => {
  it("keeps up to 4 decimals in a currency", () => {
    const usd = statusSchema.parse({
      quota_per_unit: 500_000,
      quota_display_type: "USD",
    })
    // 150 quota = $0.0003, which the 3-decimal format would show as <0.001.
    expect(formatQuotaPrecise(150, usd)).toBe("$0.0003")
  })

  it("leaves raw quota whole", () => {
    expect(formatQuotaPrecise(150)).toBe("150 quota")
  })
})

describe("keySpend", () => {
  const key = (name: string, used_quota?: number) =>
    tokenSchema.parse({ id: name.length, name, status: 1, used_quota })

  it("orders keys by spend with each key's share", () => {
    const { items, total } = keySpend([
      key("b", 100),
      key("a", 300),
      key("c"),
      key("d", -5),
    ])
    expect(total).toBe(400)
    expect(
      items.map((item) => [item.token.name, item.used, item.share])
    ).toEqual([
      ["a", 300, 0.75],
      ["b", 100, 0.25],
      ["c", 0, 0],
      ["d", 0, 0],
    ])
  })

  it("has no shares when nothing was spent", () => {
    expect(keySpend([key("a", 0)]).items[0]!.share).toBe(0)
  })
})
