import type { Point } from "./types"

export function pointSegmentDistance(
  p: Point,
  segment: { a: Point; b: Point },
): number {
  const { a, b } = segment
  const dx = b.x - a.x
  const dy = b.y - a.y
  const squaredLength = dx * dx + dy * dy
  const t =
    squaredLength === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / squaredLength),
        )
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}
