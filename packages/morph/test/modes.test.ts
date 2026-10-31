import { describe, expect, it } from "vitest";

import {
  adaptiveSampleCount,
  matchContours,
  parsePathData,
  resampleContour,
  resampleShape,
} from "@fluxionkine/geometry";
import type { Segment, Shape } from "@fluxionkine/geometry";

import { clearMorphPlanCache, createMorphPlan } from "../src/index";
import { CIRCLE_TO_SQUARE, DONUT_PAIR, MULTI_TO_MULTI, MULTI_TO_FEWER } from "./fixtures";

type XY = [number, number];

const PRECISION = 12;

function shapeOf(d: string): Shape {
  return parsePathData(d);
}

/** Anchor points: every `M` / `L` / `C` endpoint (control points excluded). */
function anchorPoints(d: string): XY[] {
  const points: XY[] = [];
  for (const contour of parsePathData(d).contours) {
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L" || segment.type === "C") {
        points.push([segment.to[0], segment.to[1]]);
      }
    }
  }
  return points;
}

/**
 * Ring anchors without the closing duplicate.
 *
 * A closed cubic loop emits `M p0 … C … p0 Z`, so the final anchor repeats the
 * start point; the ring itself has one anchor per sample.
 */
function uniqueAnchors(d: string): XY[] {
  const anchors = anchorPoints(d);
  if (anchors.length > 1) {
    const first = anchors[0]!;
    const last = anchors[anchors.length - 1]!;
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-9) {
      anchors.pop();
    }
  }
  return anchors;
}

function sampledPoints(shape: Shape, samples: number): XY[] {
  const points: XY[] = [];
  for (const sample of resampleShape(shape, { samples })) {
    const count = sample.points.length / 2;
    for (let index = 0; index < count; index += 1) {
      points.push([sample.points[index * 2] ?? 0, sample.points[index * 2 + 1] ?? 0]);
    }
  }
  return points;
}

/** Greedy nearest-neighbour multiset comparison (alignment permutes points). */
function expectSamePoints(actual: readonly XY[], expected: readonly XY[], tolerance: number): void {
  expect(actual.length).toBe(expected.length);
  const remaining: XY[] = [...actual];
  for (const [ex, ey] of expected) {
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]!;
      const distance = Math.hypot(candidate[0] - ex, candidate[1] - ey);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    expect(bestIndex, "no partner").toBeGreaterThanOrEqual(0);
    expect(bestDistance).toBeLessThanOrEqual(tolerance);
    remaining.splice(bestIndex, 1);
  }
}

/** Number of ring points in the first contour of a parsed path. */
function ringPointCount(d: string): number {
  const contour = parsePathData(d).contours[0];
  if (contour === undefined) {
    return 0;
  }
  let points = 0;
  for (const segment of contour.segments) {
    if (segment.type === "M" || segment.type === "L" || segment.type === "C") {
      points += 1;
    }
  }
  return points;
}

function segmentsOf(d: string): readonly Segment[] {
  return parsePathData(d).contours[0]?.segments ?? [];
}

describe("sampling: adaptive", () => {
  it("keeps fixed sampling as the default", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    expect(ringPointCount(plan.sample(0.5))).toBe(64);
  });

  it("uses one count per pair: max(countFrom, countTo)", () => {
    const from = shapeOf(CIRCLE_TO_SQUARE.from);
    const to = shapeOf(CIRCLE_TO_SQUARE.to);
    const expected = Math.max(
      adaptiveSampleCount(from.contours[0]!),
      adaptiveSampleCount(to.contours[0]!),
    );
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, {
      sampling: "adaptive",
    });
    expect(ringPointCount(plan.sample(0))).toBe(expected);
    expect(ringPointCount(plan.sample(1))).toBe(expected);
    expect(ringPointCount(plan.sample(0.5))).toBe(expected);
    // The circle needs 71 points at the default tolerance, so adaptive differs.
    expect(expected).not.toBe(64);
  });

  it("keeps every contour closed at every t", () => {
    const plan = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, { sampling: "adaptive" });
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const shape = parsePathData(plan.sample(t));
      expect(shape.contours.length, `t=${t}`).toBe(2);
      expect(shape.contours.every((contour) => contour.closed), `t=${t}`).toBe(true);
    }
  });

  it("reproduces the sampled endpoints within 1e-9", () => {
    const from = shapeOf(CIRCLE_TO_SQUARE.from);
    const to = shapeOf(CIRCLE_TO_SQUARE.to);
    const count = Math.max(
      adaptiveSampleCount(from.contours[0]!),
      adaptiveSampleCount(to.contours[0]!),
    );
    const expectedFrom: XY[] = [];
    const expectedTo: XY[] = [];
    const fromSample = resampleContour(from.contours[0]!, { samples: count });
    const toSample = resampleContour(to.contours[0]!, { samples: count });
    for (let index = 0; index < count; index += 1) {
      expectedFrom.push([fromSample.points[index * 2] ?? 0, fromSample.points[index * 2 + 1] ?? 0]);
      expectedTo.push([toSample.points[index * 2] ?? 0, toSample.points[index * 2 + 1] ?? 0]);
    }

    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, {
      sampling: "adaptive",
      precision: PRECISION,
    });
    expectSamePoints(anchorPoints(plan.sample(0)), expectedFrom, 1e-9);
    expectSamePoints(anchorPoints(plan.sample(1)), expectedTo, 1e-9);
  });

  it("uses per-pair counts for a multi-contour morph", () => {
    const from = shapeOf(MULTI_TO_MULTI.from);
    const to = shapeOf(MULTI_TO_MULTI.to);
    const match = matchContours(from, to);
    const plan = createMorphPlan(MULTI_TO_MULTI.from, MULTI_TO_MULTI.to, {
      sampling: "adaptive",
      precision: PRECISION,
    });

    const expectedFrom: XY[] = [];
    for (const pair of match.matches) {
      const fromContour = from.contours[pair.from]!;
      const toContour = to.contours[pair.to]!;
      const count = Math.max(adaptiveSampleCount(fromContour), adaptiveSampleCount(toContour));
      const sample = resampleContour(fromContour, { samples: count });
      for (let index = 0; index < count; index += 1) {
        expectedFrom.push([
          sample.points[index * 2] ?? 0,
          sample.points[index * 2 + 1] ?? 0,
        ]);
      }
    }
    expectSamePoints(anchorPoints(plan.sample(0)), expectedFrom, 1e-9);
  });

  it("is deterministic", () => {
    const first = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to, { sampling: "adaptive" });
    const a = first.sample(0.4);
    clearMorphPlanCache();
    const second = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to, { sampling: "adaptive" });
    expect(second.sample(0.4)).toBe(a);
  });
});

describe("output: bezier", () => {
  const pair = MULTI_TO_MULTI;

  it("emits cubic segments and stays parsable", () => {
    const plan = createMorphPlan(pair.from, pair.to, { output: "bezier" });
    const d = plan.sample(0.5);
    expect(d).toContain("C ");
    const shape = parsePathData(d);
    expect(shape.contours.length).toBe(3);
    expect(shape.contours.every((contour) => contour.closed)).toBe(true);
    for (const contour of shape.contours) {
      expect(contour.segments.some((segment) => segment.type === "C")).toBe(true);
      expect(contour.segments.every((segment) => segment.type !== "L")).toBe(true);
    }
  });

  it("passes through the sample points (endpoints within 1e-9)", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, {
      output: "bezier",
      precision: PRECISION,
    });
    const expectedFrom = sampledPoints(shapeOf(CIRCLE_TO_SQUARE.from), 64);
    const expectedTo = sampledPoints(shapeOf(CIRCLE_TO_SQUARE.to), 64);
    expectSamePoints(uniqueAnchors(plan.sample(0)), expectedFrom, 1e-9);
    expectSamePoints(uniqueAnchors(plan.sample(1)), expectedTo, 1e-9);
  });

  it("is tangent-continuous across the closing seam", () => {
    const plan = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, {
      output: "bezier",
      precision: PRECISION,
    });
    for (const contour of parsePathData(plan.sample(0.5)).contours) {
      const segments = contour.segments;
      const start = segments[0];
      const firstCubic = segments[1];
      if (start?.type !== "M" || firstCubic?.type !== "C") {
        throw new Error("expected M then C");
      }
      const lastSegment = segments[segments.length - 2];
      if (lastSegment?.type !== "C") {
        throw new Error("expected a closing cubic");
      }
      // Last segment ends on the start point (closed loop) …
      expect(lastSegment.to[0]).toBeCloseTo(start.to[0], 9);
      expect(lastSegment.to[1]).toBeCloseTo(start.to[1], 9);
      // … and the incoming/outgoing tangents at the seam agree.
      const outgoingX = firstCubic.c1[0] - start.to[0];
      const outgoingY = firstCubic.c1[1] - start.to[1];
      const incomingX = start.to[0] - lastSegment.c2[0];
      const incomingY = start.to[1] - lastSegment.c2[1];
      expect(outgoingX).toBeCloseTo(incomingX, 9);
      expect(outgoingY).toBeCloseTo(incomingY, 9);
    }
  });

  it("keeps the anchor count equal to the sample count", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { output: "bezier" });
    const d = plan.sample(0.5);
    expect(uniqueAnchors(d)).toHaveLength(64);
    // One cubic per ring segment, the closing one included; its endpoint repeats
    // the start point, so the raw anchor list holds 65 entries.
    expect(anchorPoints(d)).toHaveLength(65);
    expect(segmentsOf(d).filter((segment) => segment.type === "C")).toHaveLength(64);
  });

  it("is deterministic", () => {
    const plan = createMorphPlan(pair.from, pair.to, { output: "bezier" });
    expect(plan.sample(0.37)).toBe(plan.sample(0.37));
    clearMorphPlanCache();
    const again = createMorphPlan(pair.from, pair.to, { output: "bezier" });
    expect(again.sample(0.37)).toBe(plan.sample(0.37));
  });

  it("leaves polyline mode unchanged", () => {
    const explicit = createMorphPlan(pair.from, pair.to, { output: "polyline" });
    const implicit = createMorphPlan(pair.from, pair.to);
    const bezier = createMorphPlan(pair.from, pair.to, { output: "bezier" });
    expect(implicit.sample(0.5)).toBe(explicit.sample(0.5));
    expect(bezier.sample(0.5)).not.toBe(explicit.sample(0.5));
  });

  it("survives a collapsed (surplus) contour", () => {
    const plan = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to, {
      output: "bezier",
      precision: PRECISION,
    });
    const d = plan.sample(1);
    expect(d).not.toMatch(/NaN|Infinity/);
    const shape = parsePathData(d);
    expect(shape.contours.length).toBe(3);
    expect(shape.contours.every((contour) => contour.closed)).toBe(true);
  });

  it("composes with adaptive sampling", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, {
      sampling: "adaptive",
      output: "bezier",
    });
    const d = plan.sample(0.5);
    expect(d).toContain("C ");
    const shape = parsePathData(d);
    expect(shape.contours).toHaveLength(1);
    expect(shape.contours[0]!.closed).toBe(true);
    expect(uniqueAnchors(d)).toHaveLength(
      Math.max(
        adaptiveSampleCount(shapeOf(CIRCLE_TO_SQUARE.from).contours[0]!),
        adaptiveSampleCount(shapeOf(CIRCLE_TO_SQUARE.to).contours[0]!),
      ),
    );
  });
});
