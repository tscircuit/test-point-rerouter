import { expect, test } from "bun:test"
import { TestPointSolver } from "../lib/TestPointSolver"
import type { TestPointRoutingInput } from "../lib/types"

test("circular obstacle clearance is invariant under ccwRotationDegrees", () => {
  const input: TestPointRoutingInput = {
    layerCount: 2,
    minTraceWidth: 0.2,
    bounds: { minX: -5, maxX: 5, minY: -5, maxY: 5 },
    connections: [],
    obstacles: [
      {
        type: "rect",
        shape: "circle",
        obstacleId: "rot_circle",
        center: { x: 0, y: 1.85 },
        width: 2,
        height: 2,
        layers: ["top"],
        connectedTo: [],
        ccwRotationDegrees: 45,
      },
    ],
    traces: [
      {
        type: "pcb_trace",
        pcb_trace_id: "target",
        connection_name: "net1",
        route: [
          { route_type: "wire", x: -0.4, y: 0, width: 0.2, layer: "top" },
          { route_type: "wire", x: 0.4, y: 0, width: 0.2, layer: "top" },
        ],
      },
    ],
  }

  const solver = new TestPointSolver(input, {
    requests: [
      { name: "TP1", pcbTraceId: "target", layer: "top", diameter: 1 },
    ],
    clearance: 0.2,
    minProbeSpacing: 2.54,
    maxDetour: 0,
  })
  solver.solve()
  expect(solver.getOutput().testPoints[0]).toMatchObject({
    x: 0,
    y: 0,
    layer: "top",
  })
})
