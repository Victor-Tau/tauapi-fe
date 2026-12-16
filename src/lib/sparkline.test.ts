import { describe, expect, it } from "vitest"

import { sparklineCoords, sparklinePath } from "./sparkline"

describe("sparklineCoords", () => {
  it("spans the box: zero on the bottom, the peak on the top", () => {
    expect(sparklineCoords([0, 5, 10, 0, 0])).toEqual([
      { x: 0, y: 100 },
      { x: 25, y: 50 },
      { x: 50, y: 0 },
      { x: 75, y: 100 },
      { x: 100, y: 100 },
    ])
  })

  it("draws no usage as a flat line on the bottom", () => {
    expect(sparklineCoords([0, 0, 0]).map((point) => point.y)).toEqual([
      100, 100, 100,
    ])
  })

  it("puts a single value at the right edge", () => {
    expect(sparklineCoords([3])).toEqual([{ x: 100, y: 0 }])
    expect(sparklineCoords([0])).toEqual([{ x: 100, y: 100 }])
    expect(sparklineCoords([])).toEqual([])
  })
})

describe("sparklinePath", () => {
  it("needs two points", () => {
    expect(sparklinePath([])).toBe("")
    expect(sparklinePath([{ x: 100, y: 0 }])).toBe("")
  })

  it("keeps flat stretches flat and never leaves the box", () => {
    const path = sparklinePath(sparklineCoords([0, 0, 0, 25, 0, 0, 3, 0]))
    expect(path.startsWith("M0,100C")).toBe(true)
    // Every coordinate, control points included, stays within 0–100: the
    // curve cannot dip under the baseline next to a spike.
    const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number)
    expect(numbers.every((value) => value >= 0 && value <= 100)).toBe(true)
    // The first two segments are level on the baseline.
    expect(
      path.startsWith(
        "M0,100C4.76,100 9.53,100 14.29,100C19.05,100 23.81,100 28.57,100C",
      ),
    ).toBe(true)
  })

  it("ends at the last point", () => {
    const coords = sparklineCoords([1, 4, 2])
    expect(
      sparklinePath(coords).endsWith(` ${coords[2]!.x},${coords[2]!.y}`),
    ).toBe(true)
  })
})
