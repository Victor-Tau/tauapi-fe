import { describe, expect, it } from "vitest"

import {
  beijingMonthRange,
  exceedsMaxRange,
  minuteAnchor,
  resolvePreset,
  resolveRange,
  timeRangeFromParam,
  timeRangeToParam,
} from "./time-range"

const at = (iso: string) => new Date(iso)
const seconds = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)

describe("timezone", () => {
  it("runs in Asia/Shanghai (pinned in vitest.config.ts)", () => {
    expect(new Date("2026-01-01T00:00:00Z").getTimezoneOffset()).toBe(-480)
  })
})

describe("resolvePreset", () => {
  const now = at("2026-12-05T10:30:15+08:00")

  it("today: local midnight to now", () => {
    expect(resolvePreset("today", now)).toEqual({
      start_timestamp: seconds("2026-12-05T00:00:00+08:00"),
      end_timestamp: seconds("2026-12-05T10:30:15+08:00"),
    })
  })

  it("yesterday: the whole previous local day", () => {
    expect(resolvePreset("yesterday", now)).toEqual({
      start_timestamp: seconds("2026-12-04T00:00:00+08:00"),
      end_timestamp: seconds("2026-12-04T23:59:59+08:00"),
    })
  })

  it("7d: six whole days plus today", () => {
    expect(resolvePreset("7d", now).start_timestamp).toBe(
      seconds("2026-11-29T00:00:00+08:00")
    )
  })

  it("lastMonth: first to last second of the previous month", () => {
    expect(resolvePreset("lastMonth", now)).toEqual({
      start_timestamp: seconds("2026-11-01T00:00:00+08:00"),
      end_timestamp: seconds("2026-11-30T23:59:59+08:00"),
    })
  })
})

describe("resolveRange", () => {
  it("clamps a custom range that ends today to now", () => {
    const now = at("2026-12-05T10:30:15+08:00")
    expect(
      resolveRange(
        { kind: "custom", start: "2026-12-01", end: "2026-12-05" },
        now
      )
    ).toEqual({
      start_timestamp: seconds("2026-12-01T00:00:00+08:00"),
      end_timestamp: seconds("2026-12-05T10:30:15+08:00"),
    })
  })

  it("rejects a custom range that ends before it starts", () => {
    expect(
      resolveRange({ kind: "custom", start: "2026-12-05", end: "2026-12-01" })
    ).toBeNull()
  })
})

describe("exceedsMaxRange", () => {
  const now = at("2026-12-05T10:30:15+08:00")

  it("allows a range within the limit", () => {
    expect(exceedsMaxRange(resolvePreset("7d", now), 30, now)).toBe(false)
  })

  it("flags a range over the limit", () => {
    expect(exceedsMaxRange(resolvePreset("30d", now), 7, now)).toBe(true)
  })

  it("treats a missing or non-positive limit as unlimited", () => {
    expect(exceedsMaxRange(resolvePreset("30d", now), undefined, now)).toBe(
      false
    )
    expect(exceedsMaxRange(resolvePreset("30d", now), 0, now)).toBe(false)
  })
})

describe("minuteAnchor", () => {
  it("pins every instant of a minute to its last second", () => {
    const first = minuteAnchor(at("2026-12-05T10:30:00.000+08:00").getTime())
    const last = minuteAnchor(at("2026-12-05T10:30:59.999+08:00").getTime())
    expect(first).toEqual(at("2026-12-05T10:30:59+08:00"))
    expect(last).toEqual(first)
  })

  it("never crosses into the next day", () => {
    const anchor = minuteAnchor(at("2026-12-05T23:59:30+08:00").getTime())
    expect(anchor.getDate()).toBe(5)
  })

  it("gives the same preset bounds within one minute", () => {
    const a = resolvePreset(
      "today",
      minuteAnchor(at("2026-12-05T10:30:01+08:00").getTime())
    )
    const b = resolvePreset(
      "today",
      minuteAnchor(at("2026-12-05T10:30:58+08:00").getTime())
    )
    expect(a).toEqual(b)
  })
})

describe("time range URL form", () => {
  it("round-trips presets and custom dates", () => {
    expect(timeRangeToParam({ kind: "preset", preset: "7d" })).toBe("7d")
    expect(timeRangeFromParam("7d")).toEqual({ kind: "preset", preset: "7d" })
    const custom = {
      kind: "custom",
      start: "2026-11-01",
      end: "2026-11-30",
    } as const
    expect(timeRangeFromParam(timeRangeToParam(custom))).toEqual(custom)
  })

  it("rejects malformed or impossible values", () => {
    expect(timeRangeFromParam(null)).toBeNull()
    expect(timeRangeFromParam("")).toBeNull()
    expect(timeRangeFromParam("8d")).toBeNull()
    expect(timeRangeFromParam("2026-02-30~2026-03-01")).toBeNull()
    expect(timeRangeFromParam("2026-12-05~2026-12-01")).toBeNull()
    expect(timeRangeFromParam("2026-12-01")).toBeNull()
  })
})

describe("beijingMonthRange", () => {
  it("starts at 00:00 on the 1st in Beijing, whatever the browser zone", () => {
    const now = at("2026-12-13T08:00:00Z")
    expect(beijingMonthRange(now)).toEqual({
      start_timestamp: Date.parse("2026-11-30T16:00:00Z") / 1000,
      end_timestamp: Date.parse("2026-12-13T08:00:00Z") / 1000,
    })
  })

  it("is already the next month in Beijing before UTC midnight", () => {
    // 2026-12-31 17:00 UTC is 2027-01-01 01:00 in Beijing.
    const now = at("2026-12-31T17:00:00Z")
    expect(beijingMonthRange(now).start_timestamp).toBe(
      Date.parse("2026-12-31T16:00:00Z") / 1000
    )
  })
})
