import type { Via, Wire } from "./types"

/**
 * Determine the copper layer of an adjacent route segment between two
 * wire/via vertices. For wire-to-via and via-to-wire transitions, copper runs
 * on the wire point's layer regardless of via `from_layer`/`to_layer` order.
 */
export function getRouteSegmentLayer(
  p: Wire | Via,
  q: Wire | Via,
): string | null {
  if (p.route_type === "wire") {
    return q.route_type === "wire" && p.layer !== q.layer ? null : p.layer
  }
  if (q.route_type === "wire") {
    return q.layer
  }
  return p.to_layer === q.from_layer ? p.to_layer : null
}
