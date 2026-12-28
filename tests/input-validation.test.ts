import { expect, test } from "bun:test"
import { TestPointSolver } from "../lib/TestPointSolver"
import type { TestPointRoutingInput } from "../lib/types"
import fixtureInput from "./fixtures/astra-pd-power-supply.srj.json"

const input: TestPointRoutingInput = {
  layerCount: 2,
  minTraceWidth: 0.2,
  bounds: { minX: -6, maxX: 6, minY: -5, maxY: 5 },
  obstacles: [],
  traces: [
    {
      pcbTraceId: "target",
      layer: "top",
      width: 0.2,
      route: [
        { x: -2, y: 0 },
        { x: 2, y: 0 },
      ],
    },
    {
      pcbTraceId: "foreign",
      layer: "top",
      width: 0.2,
      route: [
        { x: -4, y: 0.4 },
        { x: 4, y: 0.4 },
      ],
    },
  ] as TestPointRoutingInput["traces"],
}

const options = {
  requests: [
    { name: "TP1", pcbTraceId: "target", layer: "top" as const, diameter: 1 },
  ],
  clearance: 0.2,
  minProbeSpacing: 2.54,
  maxDetour: 0,
}

test("rejects a non-finite trace width or trace-to-pad clearance", () => {
  // A NaN input is not caught by the distance comparisons that use it - every
  // comparison against NaN is false - so it must be rejected up front instead
  // of silently accepting an overlap.
  for (const patch of [
    { minTraceWidth: Number.NaN },
    { minTraceToPadEdgeClearance: Number.NaN },
    { minBoardEdgeClearance: Number.NaN },
    { minViaPadDiameter: Number.NaN },
    { minTraceWidth: -0.2 },
  ]) {
    expect(
      () => new TestPointSolver({ ...input, ...patch }, options),
    ).toThrow(/must be finite and nonnegative/)
  }
})

test("still accepts valid numeric input", () => {
  const fixture = fixtureInput as TestPointRoutingInput
  expect(
    () =>
      new TestPointSolver(
        { ...fixture, minTraceToPadEdgeClearance: 0.2 },
        {
          requests: [
            {
              name: "TP",
              pcbTraceId: "source_net_33_mst0_0",
              layer: "bottom" as const,
              diameter: 1,
            },
          ],
          clearance: 0.2,
          minProbeSpacing: 2.54,
          maxDetour: 1,
        },
      ),
  ).not.toThrow()
})
