import { pointSegmentDistance } from "./pointSegmentDistance"
import { segmentDistance } from "./segmentDistance"
import type { Point, RoutingTrace, TestPointRoutingInput } from "./types"

export type SegmentClearanceQuery = {
  a: Point
  b: Point
  radius: number
  layer: string
  trace: RoutingTrace
  checkProbeSpacing: boolean
  clearance: number
  minProbeSpacing: number
  input: TestPointRoutingInput
  obstacles: TestPointRoutingInput["obstacles"]
  traces: RoutingTrace[] | undefined
  testPoints: Array<Point & { layer: "top" | "bottom"; diameter: number }>
}

/** Conservative swept-circle clearance check against all input copper and obstacles. */
export function isSegmentClear(query: SegmentClearanceQuery): boolean {
  const {
    a,
    b,
    radius,
    layer,
    trace,
    checkProbeSpacing,
    minProbeSpacing,
    input,
    obstacles,
    traces,
    testPoints,
  } = query
  const clearance = Math.max(
    query.clearance,
    input.minTraceToPadEdgeClearance ?? 0,
    input.minPadEdgeToPadEdgeClearance ?? 0,
    input.minViaEdgeToPadEdgeClearance ?? 0,
    input.minTraceToHoleEdgeClearance ?? 0,
  )
  const margin = radius + Math.max(clearance, input.minBoardEdgeClearance ?? 0)
  const bounds = input.bounds
  for (const p of [a, b]) {
    if (
      p.x < bounds.minX + margin ||
      p.x > bounds.maxX - margin ||
      p.y < bounds.minY + margin ||
      p.y > bounds.maxY - margin
    )
      return false
  }
  const seg = { a, b }
  if (input.outline) {
    const polygon = input.outline
    for (const p of [a, b]) {
      let inside = false
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const u = polygon[i]
        const v = polygon[j]
        if (!u || !v) continue
        if (
          u.y > p.y !== v.y > p.y &&
          p.x < ((v.x - u.x) * (p.y - u.y)) / (v.y - u.y) + u.x
        )
          inside = !inside
      }
      if (!inside) return false
    }
    for (let i = 0; i < polygon.length; i++) {
      const u = polygon[i]
      const v = polygon[(i + 1) % polygon.length]
      if (!u || !v) continue
      if (segmentDistance(seg, { a: u, b: v }) < margin) return false
    }
  }
  for (const obstacle of obstacles) {
    if (!obstacle.layers.includes(layer)) continue
    if (obstacle.shape === "circle") {
      const obstacleRadius = Math.max(obstacle.width, obstacle.height) / 2
      if (
        pointSegmentDistance(obstacle.center, seg) <
        radius + clearance + obstacleRadius
      )
        return false
      continue
    }
    // Circumscribed AABB for rotated rectangles is intentionally conservative.
    const angle = ((obstacle.ccwRotationDegrees ?? 0) * Math.PI) / 180
    const halfX =
      (Math.abs(Math.cos(angle)) * obstacle.width +
        Math.abs(Math.sin(angle)) * obstacle.height) /
      2
    const halfY =
      (Math.abs(Math.sin(angle)) * obstacle.width +
        Math.abs(Math.cos(angle)) * obstacle.height) /
      2
    const minX = obstacle.center.x - halfX
    const maxX = obstacle.center.x + halfX
    const minY = obstacle.center.y - halfY
    const maxY = obstacle.center.y + halfY
    if (
      (a.x >= minX && a.x <= maxX && a.y >= minY && a.y <= maxY) ||
      (b.x >= minX && b.x <= maxX && b.y >= minY && b.y <= maxY)
    )
      return false
    const corners = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ]
    for (let i = 0; i < 4; i++) {
      const c1 = corners[i]
      const c2 = corners[(i + 1) % 4]
      if (!c1 || !c2) continue
      if (segmentDistance(seg, { a: c1, b: c2 }) < radius + clearance)
        return false
    }
  }
  for (const other of traces ?? []) {
    for (let i = 0; i < other.route.length; i++) {
      const p = other.route[i]
      const q = other.route[i + 1]
      if (!p) continue
      if (p.route_type === "via") {
        // Through-via barrel, including intermediate layers; no via-in-pad.
        const viaDiameter =
          p.via_diameter ??
          input.minViaPadDiameter ??
          input.minViaDiameter ??
          0.6
        if (pointSegmentDistance(p, seg) < radius + clearance + viaDiameter / 2)
          return false
      }
      if (other.pcb_trace_id === trace.pcb_trace_id) continue
      if (
        !q ||
        (p.route_type !== "wire" && p.route_type !== "via") ||
        (q.route_type !== "wire" && q.route_type !== "via")
      )
        continue
      const fromLayer = p.route_type === "wire" ? p.layer : p.to_layer
      const toLayer = q.route_type === "wire" ? q.layer : q.from_layer
      const width = Math.max(
        p.route_type === "wire" ? p.width : 0,
        q.route_type === "wire" ? q.width : 0,
        input.minTraceWidth,
      )
      if (
        fromLayer === layer &&
        toLayer === layer &&
        segmentDistance(seg, { a: p, b: q }) < radius + clearance + width / 2
      )
        return false
    }
  }
  for (const pad of testPoints) {
    if (pad.layer !== layer) continue
    const distance = pointSegmentDistance(pad, seg)
    if (
      distance < radius + pad.diameter / 2 + clearance ||
      (checkProbeSpacing && distance < minProbeSpacing)
    )
      return false
  }
  return true
}
