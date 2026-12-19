import { expect, test } from "bun:test"
import { getRoutingGraphics } from "../lib/getRoutingGraphics"
import { TestPointSolver } from "../lib/TestPointSolver"
import type { TestPointRoutingInput, Via, Wire } from "../lib/types"

function makeInput(foreignRoute: Array<Wire | Via>): TestPointRoutingInput {
  return {
    layerCount: 2,
    minTraceWidth: 0.2,
    bounds: { minX: -6, maxX: 6, minY: -5, maxY: 5 },
    obstacles: [],
    connections: [],
    traces: [
      {
        type: "pcb_trace",
        pcb_trace_id: "target",
        connection_name: "signal",
        route: [
          { route_type: "wire", x: -2, y: 0, width: 0.2, layer: "bottom" },
          { route_type: "wire", x: 2, y: 0, width: 0.2, layer: "bottom" },
        ],
      },
      {
        type: "pcb_trace",
        pcb_trace_id: "foreign",
        connection_name: "other",
        route: foreignRoute,
      },
    ],
  }
}

test("clears foreign wire->via segments even when via from_layer/to_layer are reversed", () => {
  // Foreign trace runs along y = 0.4 on bottom from x = -4 to a via at x = 4
  // whose from_layer/to_layer are stored as top->bottom instead of bottom->top.
  const input = makeInput([
    { route_type: "wire", x: -4, y: 0.4, width: 0.2, layer: "bottom" },
    {
      route_type: "via",
      x: 4,
      y: 0.4,
      from_layer: "top",
      to_layer: "bottom",
      via_diameter: 0.6,
    },
  ])

  const noDetour = new TestPointSolver(input, {
    requests: [
      { name: "TP1", pcbTraceId: "target", layer: "bottom", diameter: 1 },
    ],
    clearance: 0.2,
    minProbeSpacing: 2.54,
    maxDetour: 0,
  })
  expect(() => noDetour.solve()).toThrow("No clearance-safe")

  const withDetour = new TestPointSolver(input, {
    requests: [
      { name: "TP1", pcbTraceId: "target", layer: "bottom", diameter: 1 },
    ],
    clearance: 0.2,
    minProbeSpacing: 2.54,
    maxDetour: 1,
  })
  withDetour.solve()
  const pad = withDetour.getOutput().testPoints[0]!
  // Required center-to-center distance from y = 0.4: 0.5 + 0.2 + 0.1 = 0.8 mm -> y <= -0.4
  expect(Math.abs(pad.y - 0.4)).toBeGreaterThanOrEqual(0.8 - 1e-6)

  const graphics = getRoutingGraphics(input)
  const foreignLine = graphics.lines?.find(
    (line) =>
      line.points.length === 2 &&
      line.points[0]!.x === -4 &&
      line.points[1]!.x === 4,
  )
  expect(foreignLine).toBeDefined()
  expect(foreignLine!.layer).toBe("z1")
})

test("clears foreign via->wire segments even when via from_layer/to_layer are reversed", () => {
  const input = makeInput([
    {
      route_type: "via",
      x: -4,
      y: 0.4,
      from_layer: "bottom",
      to_layer: "top",
      via_diameter: 0.6,
    },
    { route_type: "wire", x: 4, y: 0.4, width: 0.2, layer: "bottom" },
  ])

  const noDetour = new TestPointSolver(input, {
    requests: [
      { name: "TP1", pcbTraceId: "target", layer: "bottom", diameter: 1 },
    ],
    clearance: 0.2,
    minProbeSpacing: 2.54,
    maxDetour: 0,
  })
  expect(() => noDetour.solve()).toThrow("No clearance-safe")

  const graphics = getRoutingGraphics(input)
  const foreignLine = graphics.lines?.find(
    (line) =>
      line.points.length === 2 &&
      line.points[0]!.x === -4 &&
      line.points[1]!.x === 4,
  )
  expect(foreignLine).toBeDefined()
  expect(foreignLine!.layer).toBe("z1")
})
