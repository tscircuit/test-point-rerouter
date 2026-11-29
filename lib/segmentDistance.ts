import { pointSegmentDistance } from "./pointSegmentDistance"
import type { Point } from "./types"

export function segmentDistance(
  first: { a: Point; b: Point },
  second: { a: Point; b: Point },
): number {
  const { a, b } = first
  const { a: c, b: d } = second
  const abCrossAc = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const abCrossAd = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x)
  const cdCrossCa = (d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x)
  const cdCrossCb = (d.x - c.x) * (b.y - c.y) - (d.y - c.y) * (b.x - c.x)
  if (abCrossAc * abCrossAd < 0 && cdCrossCa * cdCrossCb < 0) return 0
  return Math.min(
    pointSegmentDistance(a, second),
    pointSegmentDistance(b, second),
    pointSegmentDistance(c, first),
    pointSegmentDistance(d, first),
  )
}
