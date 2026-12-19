import { expect, test } from "bun:test"
import { TestPointSolver } from "../lib/TestPointSolver"
import type { TestPointRoutingInput } from "../lib/types"

const input: TestPointRoutingInput = {
  layerCount: 2,
  minTraceWidth: 0.2,
  bounds: { minX: -6, maxX: 6, minY: -5, maxY: 5 },
  obstacles: [],
  traces: [
    {
      type: "pcb_trace",
      pcb_trace_id: "target",
      connection_name: "signal",
      route: [
        { route_type: "wire", x: -2, y: 0, width: 0.2, layer: "top" },
        { route_type: "wire", x: 2, y: 0, width: 0.2, layer: "top" },
      ],
    },
    {
      type: "pcb_trace",
      pcb_trace_id: "foreign",
      connection_name: "other",
      route: [
        { route_type: "wire", x: -4, y: 0.4, width: 0.2, layer: "top" },
        { route_type: "wire", x: 4, y: 0.4, width: 0.2, layer: "top" },
      ],
    },
  ],
}

const options = {
  requests: [
    { name: "TP1", pcbTraceId: "target", layer: "top" as const, diameter: 1 },
  ],
  clearance: 0.2,
  minProbeSpacing: 2.54,
  maxDetour: 0,
}

const clearanceFields = [
  "minTraceToPadEdgeClearance",
  "minPadEdgeToPadEdgeClearance",
  "minViaEdgeToPadEdgeClearance",
  "minTraceToHoleEdgeClearance",
  "minBoardEdgeClearance",
] as const

test("valid input still blocks overlapping test point placement", () => {
  const solver = new TestPointSolver(input, options)
  expect(() => solver.solve()).toThrow("No clearance-safe")
})

for (const field of clearanceFields) {
  test(`rejects invalid ${field} before routing`, () => {
    for (const value of [NaN, Infinity, -Infinity, -0.1]) {
      expect(
        () => new TestPointSolver({ ...input, [field]: value }, options),
      ).toThrow(field)
    }
  })

  test(`accepts zero ${field} without relaxing clearance`, () => {
    const solver = new TestPointSolver({ ...input, [field]: 0 }, options)
    expect(() => solver.solve()).toThrow("No clearance-safe")
  })
}

test("rejects nonpositive or nonfinite minimum trace width", () => {
  for (const minTraceWidth of [NaN, Infinity, -Infinity, -0.1, 0]) {
    expect(
      () => new TestPointSolver({ ...input, minTraceWidth }, options),
    ).toThrow("minTraceWidth")
  }
})
