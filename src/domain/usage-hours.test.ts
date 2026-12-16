import { describe, expect, it } from "vitest"

import { usageByHour } from "./usage-hours"

/** Unix seconds of a Beijing wall-clock time on 2026-12-16 (TZ is pinned). */
const at = (time: string) =>
  Math.floor(new Date(`2026-12-16T${time}:00+08:00`).getTime() / 1000)

const row = (time: string, count: number, quota: number, tokens: number) => ({
  created_at: at(time),
  count,
  quota,
  token_used: tokens,
})

describe("usageByHour", () => {
  const range = { start_timestamp: at("00:00"), end_timestamp: at("08:17") }

  it("has every hour from the start to the current one, quiet ones as zeroes", () => {
    const hours = usageByHour([], range)
    expect(hours.map((hour) => hour.start)).toEqual(
      ["00", "01", "02", "03", "04", "05", "06", "07", "08"].map((hour) =>
        at(`${hour}:00`),
      ),
    )
    expect(
      hours.every((hour) => hour.requests + hour.quota + hour.tokens === 0),
    ).toBe(true)
  })

  it("sums the rows of one hour (one row per model)", () => {
    const hours = usageByHour(
      [
        row("02:00", 20, 9000, 90_000),
        row("02:00", 5, 1000, 13_000),
        row("07:00", 1, 10, 100),
      ],
      range,
    )
    expect(hours[2]).toEqual({
      start: at("02:00"),
      requests: 25,
      quota: 10_000,
      tokens: 103_000,
    })
    expect(hours[7]).toEqual({
      start: at("07:00"),
      requests: 1,
      quota: 10,
      tokens: 100,
    })
    expect(hours[3]!.requests).toBe(0)
  })

  it("leaves out rows outside the range", () => {
    const yesterday = {
      ...row("23:00", 4, 400, 4000),
      created_at: at("00:00") - 3600,
    }
    const hours = usageByHour([yesterday, row("09:00", 3, 300, 3000)], range)
    expect(hours.reduce((sum, hour) => sum + hour.requests, 0)).toBe(0)
  })

  it("is a single hour just after midnight", () => {
    expect(
      usageByHour([row("00:00", 2, 20, 200)], {
        start_timestamp: at("00:00"),
        end_timestamp: at("00:05"),
      }),
    ).toEqual([{ start: at("00:00"), requests: 2, quota: 20, tokens: 200 }])
  })
})
