import { BaseSolver } from "@tscircuit/solver-utils"
import type { GraphicsObject } from "graphics-debug"
import type { TestPointRoutingInput, RoutingTrace, Point, Wire } from "./types"
import { getRoutingGraphics } from "./getRoutingGraphics"
import { isSegmentClear } from "./isSegmentClear"

export type TestPointRequest = {
  name: string
  pcbTraceId: string
  layer: "top" | "bottom"
  diameter: number
}
/** Board coordinates in mm, +X right, +Y up; layer identifies the probe face. */
export type RoutedTestPoint = Point &
  TestPointRequest & {
    connectionName: string
  }
export type TestPointOptions = {
  requests: TestPointRequest[]
  clearance: number
  minProbeSpacing: number
  /** Maximum perpendicular displacement of a local trace detour, mm. Zero disables detours. */
  maxDetour: number
  sampleStep?: number
}
export type TestPointOutput<
  T extends TestPointRoutingInput = TestPointRoutingInput,
> = T & { testPoints: RoutedTestPoint[] }

/** Opt-in post-routing phase. One requested test point is placed per step.
 * Preserves all other traces and refuses to emit a partial successful result.
 * Searches inline candidates first, then bounded triangular local detours.
 */
export class TestPointSolver<
  T extends TestPointRoutingInput = TestPointRoutingInput,
> extends BaseSolver {
  private output: TestPointOutput<T>
  private requestIndex = 0

  constructor(
    private input: T,
    private options: TestPointOptions,
  ) {
    super()
    for (const [name, value] of Object.entries({
      clearance: options.clearance,
      minProbeSpacing: options.minProbeSpacing,
      maxDetour: options.maxDetour,
    })) {
      if (!Number.isFinite(value) || value < 0)
        throw new Error(`${name} must be finite and nonnegative`)
    }
    if (
      !Number.isFinite(options.sampleStep ?? 0.25) ||
      (options.sampleStep ?? 0.25) <= 0
    ) {
      throw new Error("sampleStep must be finite and positive")
    }
    if (
      new Set(options.requests.map((r) => r.name)).size !==
      options.requests.length
    ) {
      throw new Error("Test point names must be unique")
    }
    for (const request of options.requests) {
      if (
        !request.name ||
        !Number.isFinite(request.diameter) ||
        request.diameter <= 0 ||
        !["top", "bottom"].includes(request.layer)
      )
        throw new Error("Invalid test point request")
      if (
        input.traces?.filter((t) => t.pcb_trace_id === request.pcbTraceId)
          .length !== 1
      ) {
        throw new Error(
          `Test point ${request.name} requires one existing trace`,
        )
      }
    }
    if (input.outline && input.outline.length < 3)
      throw new Error("Board outline needs at least three vertices")
    for (const obstacle of input.obstacles) {
      if (
        ![
          obstacle.center.x,
          obstacle.center.y,
          obstacle.width,
          obstacle.height,
        ].every(Number.isFinite) ||
        obstacle.width < 0 ||
        obstacle.height < 0
      )
        throw new Error("Invalid test point obstacle geometry")
    }
    for (const trace of input.traces ?? []) {
      if (
        trace.route.some(
          (p) => p.route_type !== "wire" && p.route_type !== "via",
        )
      ) {
        throw new Error(
          "Test point phase requires explicit wire/via copper geometry",
        )
      }
    }
    this.output = { ...structuredClone(input), testPoints: [] }
    this.MAX_ITERATIONS = options.requests.length + 1
  }

  /** Conservative swept-circle clearance check against all input copper and obstacles. */
  private isClear(
    a: Point,
    b: Point,
    radius: number,
    layer: string,
    trace: RoutingTrace,
    checkProbeSpacing: boolean,
  ): boolean {
    return isSegmentClear({
      a,
      b,
      radius,
      layer,
      trace,
      checkProbeSpacing,
      clearance: this.options.clearance,
      minProbeSpacing: this.options.minProbeSpacing,
      input: this.input,
      obstacles: this.output.obstacles,
      traces: this.output.traces,
      testPoints: this.output.testPoints,
    })
  }

  override _step(): void {
    const request = this.options.requests[this.requestIndex]
    if (!request) {
      this.solved = true
      return
    }
    const trace = this.output.traces!.find(
      (t) => t.pcb_trace_id === request.pcbTraceId,
    )!
    const step = this.options.sampleStep ?? 0.25
    const offsets = [0]
    for (let d = step; d <= this.options.maxDetour + 1e-9; d += step)
      offsets.push(d, -d)
    for (const offset of offsets) {
      for (let i = 0; i < trace.route.length - 1; i++) {
        const a = trace.route[i]!,
          b = trace.route[i + 1]!
        if (
          a.route_type !== "wire" ||
          b.route_type !== "wire" ||
          a.layer !== request.layer ||
          b.layer !== request.layer ||
          a.width !== b.width
        )
          continue
        const length = Math.hypot(b.x - a.x, b.y - a.y)
        if (length < step * 2) continue
        const count = Math.ceil(length / step)
        // Center first, then evenly sampled interior positions; deterministic.
        const fractions = [
          0.5,
          ...Array.from({ length: count - 1 }, (_, j) => (j + 1) / count),
        ]
        for (const t of fractions) {
          const p = {
            x: a.x + (b.x - a.x) * t - ((b.y - a.y) / length) * offset,
            y: a.y + (b.y - a.y) * t + ((b.x - a.x) / length) * offset,
          }
          if (
            !this.isClear(
              p,
              p,
              request.diameter / 2,
              request.layer,
              trace,
              true,
            )
          )
            continue
          // Check the entire changed segment, not just the landing pad.
          if (
            offset !== 0 &&
            (!this.isClear(a, p, a.width / 2, request.layer, trace, false) ||
              !this.isClear(p, b, a.width / 2, request.layer, trace, false))
          )
            continue
          const wire: Wire = {
            route_type: "wire",
            ...p,
            width: a.width,
            layer: a.layer,
          }
          trace.route.splice(i + 1, 0, wire)
          this.output.testPoints.push({
            ...request,
            ...p,
            connectionName: trace.connection_name,
          })
          this.requestIndex++
          return
        }
      }
    }
    throw new Error(
      `No clearance-safe test point placement for ${request.name}`,
    )
  }

  override getConstructorParams(): [T, TestPointOptions] {
    return [this.input, this.options]
  }

  override getOutput(): TestPointOutput<T> {
    if (!this.solved) throw new Error("Test point phase has not solved")
    const result = structuredClone(this.output)
    result.obstacles.push(
      ...result.testPoints.map((pad) => ({
        type: "rect" as const,
        shape: "circle" as const,
        obstacleId: `test_point_${pad.name}`,
        center: { x: pad.x, y: pad.y },
        width: pad.diameter,
        height: pad.diameter,
        layers: [pad.layer],
        connectedTo: [pad.connectionName],
      })),
    )
    return result
  }

  override visualize(): GraphicsObject {
    const graphics = getRoutingGraphics(this.output)
    for (const pad of this.output.testPoints) {
      graphics.circles.push({
        center: { x: pad.x, y: pad.y },
        radius: pad.diameter / 2,
        fill: "#e6ac00",
        stroke: "#503600",
        label: pad.name,
        layer: pad.layer === "top" ? "z0" : `z${this.input.layerCount - 1}`,
      })
    }
    return graphics
  }
}
