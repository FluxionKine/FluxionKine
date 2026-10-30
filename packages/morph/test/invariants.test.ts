import { describe, expect, it } from "vitest";

import { parsePathData, resampleShape } from "@fluxionkine/geometry";
import type { SampledContour } from "@fluxionkine/geometry";

import { createMorphPlan } from "../src/index";
import { ALL_MORPH_FIXTURES } from "./fixtures";
import type { MorphFixturePair } from "./fixtures";

type XY = [number, number];

const SAMPLES = 64;
/** High precision so the 1e-9 endpoint bound is meaningful, not masked by rounding. */
const PRECISION = 12;

function contourPoints(d: string): XY[] {
  const points: XY[] = [];
  for (const contour of parsePathData(d).contours) {
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L") {
        points.push([segment.to[0], segment.to[1]]);
      }
    }
  }
  return points;
}

function sampledPoints(samples: readonly SampledContour[]): XY[] {
  const points: XY[] = [];
  for (const sample of samples) {
    const count = sample.points.length / 2;
    for (let index = 0; index < count; index += 1) {
      points.push([sample.points[index * 2] ?? 0, sample.points[index * 2 + 1] ?? 0]);
    }
  }
  return points;
}

function sorted(points: readonly XY[]): XY[] {
  return [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/**
 * Compares two point multisets (order-independent, since alignment rotates the
 * `to` side and matching may permute contour order).
 *
 * Uses greedy nearest-neighbour pairing rather than sorting: coordinates that
 * differ by ~1e-12 (the formatting error) can flip their sort order when two
 * points share an x, which would compare points from opposite edges.
 */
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
    expect(bestIndex).toBeGreaterThanOrEqual(0);
    expect(bestDistance, `no partner within ${tolerance}`).toBeLessThanOrEqual(tolerance);
    remaining.splice(bestIndex, 1);
  }
  expect(remaining).toHaveLength(0);
}

function roundTo(value: number, precision: number): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function boundsOf(points: readonly XY[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

function describeFixture(fixture: MorphFixturePair): void {
  const expectedContours = Math.max(fixture.fromContours, fixture.toContours);
  const plan = createMorphPlan(fixture.from, fixture.to, { samples: SAMPLES, precision: PRECISION });
  const fromPoints = sampledPoints(resampleShape(parsePathData(fixture.from), { samples: SAMPLES }));
  const toPoints = sampledPoints(resampleShape(parsePathData(fixture.to), { samples: SAMPLES }));

  it("emits one closed contour per pair", () => {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const shape = parsePathData(plan.sample(t));
      expect(shape.contours.length, `t=${t}`).toBe(expectedContours);
      expect(
        shape.contours.every((contour) => contour.closed),
        `t=${t}`,
      ).toBe(true);
    }
  });

  it("keeps every coordinate finite and the path parsable at any t", () => {
    for (const t of [-0.2, 0, 0.25, 0.5, 0.75, 1, 1.2]) {
      const d = plan.sample(t);
      expect(d, `t=${t}`).not.toMatch(/NaN|Infinity/);
      const shape = parsePathData(d);
      expect(shape.contours.length, `t=${t}`).toBe(expectedContours);
      for (const point of contourPoints(d)) {
        expect(Number.isFinite(point[0])).toBe(true);
        expect(Number.isFinite(point[1])).toBe(true);
      }
    }
  });

  it("reproduces from's sampled points at t = 0 within 1e-9", () => {
    expectSamePoints(contourPoints(plan.sample(0)), fromPoints, 1e-9);
  });

  if (fixture.fromContours === fixture.toContours) {
    it("reproduces to's sampled points at t = 1 within 1e-9", () => {
      expectSamePoints(contourPoints(plan.sample(1)), toPoints, 1e-9);
    });
  }

  it("keeps t = 0.5 inside the endpoints' bounding box (linear interpolation)", () => {
    const box = boundsOf([...contourPoints(plan.sample(0)), ...contourPoints(plan.sample(1))]);
    for (const [x, y] of contourPoints(plan.sample(0.5))) {
      expect(x).toBeGreaterThanOrEqual(box.minX - 1e-9);
      expect(x).toBeLessThanOrEqual(box.maxX + 1e-9);
      expect(y).toBeGreaterThanOrEqual(box.minY - 1e-9);
      expect(y).toBeLessThanOrEqual(box.maxY + 1e-9);
    }
  });

  it("rounds endpoints to the configured precision at the default settings", () => {
    const coarse = createMorphPlan(fixture.from, fixture.to, { samples: SAMPLES });
    const rounded = fromPoints.map(([x, y]): XY => [roundTo(x, 3), roundTo(y, 3)]);
    // The serializer emits exactly the rounded value, so this is equality, not
    // a tolerance check: precision 3 is reproducible by construction.
    expectSamePoints(contourPoints(coarse.sample(0)), rounded, 0);
  });
}

describe("morph invariants (M3-03)", () => {
  for (const fixture of ALL_MORPH_FIXTURES) {
    describe(fixture.name, () => {
      describeFixture(fixture);
    });
  }

  it("is a no-op morph when both inputs are the same shape", () => {
    const fixture = ALL_MORPH_FIXTURES[0]!;
    const plan = createMorphPlan(fixture.from, fixture.from, { precision: PRECISION });
    expect(plan.sample(0)).toBe(plan.sample(1));
    expect(plan.sample(0)).toBe(plan.sample(0.5));
  });

  it("handles a shape with many contours against a single one", () => {
    const plan = createMorphPlan(
      "M0 0 H10 V10 H0 Z M20 0 H30 V10 H20 Z M40 0 H50 V10 H40 Z",
      "M0 0 H100 V100 H0 Z",
      { precision: PRECISION },
    );
    const mid = parsePathData(plan.sample(0.5));
    expect(mid.contours.length).toBe(3);
    expect(mid.contours.every((contour) => contour.closed)).toBe(true);
  });

  it("survives a degenerate input contour", () => {
    const plan = createMorphPlan("M0 0 H100 V100 H0 Z M35.9,32.5", "M5 5 H95 V95 H5 Z", {
      precision: PRECISION,
    });
    for (const t of [0, 0.5, 1]) {
      const d = plan.sample(t);
      expect(d).not.toMatch(/NaN|Infinity/);
      expect(parsePathData(d).contours.every((contour) => contour.closed)).toBe(true);
    }
  });
});
