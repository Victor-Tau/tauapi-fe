/** A point of a sparkline in its 0–100 box (x left to right, y top down). */
export interface SparkCoord {
  x: number
  y: number
}

const round = (value: number) => Math.round(value * 100) / 100

/**
 * Evenly spaced values laid out in a 0–100 box: the first at the left edge,
 * the last at the right, zero on the bottom edge and the largest value on
 * the top. All zeroes is a flat line on the bottom; a single value sits at
 * the right edge.
 */
export function sparklineCoords(values: readonly number[]): SparkCoord[] {
  const max = Math.max(0, ...values)
  const step = values.length > 1 ? 100 / (values.length - 1) : 0
  return values.map((value, index) => ({
    x: values.length > 1 ? round(index * step) : 100,
    y: max > 0 ? round(100 - (Math.max(0, value) / max) * 100) : 100,
  }))
}

/**
 * A smooth SVG path through the points that never overshoots them (monotone
 * cubic, Fritsch–Butland tangents): flat stretches stay flat and a spike
 * does not dip under the baseline beside it. Empty for fewer than 2 points.
 */
export function sparklinePath(coords: readonly SparkCoord[]): string {
  if (coords.length < 2) return ""
  const slopes = coords
    .slice(1)
    .map(
      (point, index) =>
        (point.y - coords[index]!.y) / (point.x - coords[index]!.x),
    )
  const tangents = coords.map((_, index) => {
    const before = slopes[index - 1]
    const after = slopes[index]
    if (before === undefined) return after!
    if (after === undefined) return before
    // A peak, a dip or the edge of a flat stretch: level through the point.
    if (before * after <= 0) return 0
    return (2 * before * after) / (before + after)
  })
  let path = `M${coords[0]!.x},${coords[0]!.y}`
  for (let index = 1; index < coords.length; index++) {
    const from = coords[index - 1]!
    const to = coords[index]!
    const third = (to.x - from.x) / 3
    path +=
      `C${round(from.x + third)},${round(from.y + tangents[index - 1]! * third)}` +
      ` ${round(to.x - third)},${round(to.y - tangents[index]! * third)}` +
      ` ${to.x},${to.y}`
  }
  return path
}
