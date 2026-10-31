import { describe, expect, it } from "vitest";

import { perimeter } from "../src/measure/perimeter";
import { circle, line, polygon } from "../src/primitives";
import {
  DEFAULT_ADAPTIVE_MAX_SAMPLES,
  DEFAULT_ADAPTIVE_MIN_SAMPLES,
  DEFAULT_ADAPTIVE_TOLERANCE,
  adaptiveSampleCount,
} from "../src/sample/adaptive";
import { parsePathData } from "../src/shape";
import type { Contour, Point } from "../src/types";
import { DEGENERATE_PATH } from "./fixtures/handwritten";

/** Five-pointed star, alternating outer/inner radius, starting at the top. */
function starPoints(outer: number, inner: number, points: number): Point[] {
  const coordinates: Point[] = [];
  for (let index = 0; index < points * 2; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (index * Math.PI) / points;
    coordinates.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
  }
  return coordinates;
}

function contourOf(d: string): Contour {
  const contour = parsePathData(d).contours[0];
  if (contour === undefined) {
    throw new Error(`expected one contour in ${d}`);
  }
  return contour;
}

describe("adaptiveSampleCount: defaults", () => {
  it("exposes the documented defaults", () => {
    expect(DEFAULT_ADAPTIVE_TOLERANCE).toBe(0.05);
    expect(DEFAULT_ADAPTIVE_MIN_SAMPLES).toBe(16);
    expect(DEFAULT_ADAPTIVE_MAX_SAMPLES).toBe(512);
  });
});

describe("adaptiveSampleCount: degenerate geometry", () => {
  it("returns the minimum for a straight line", () => {
    expect(adaptiveSampleCount(line(0, 0, 100, 0))).toBe(DEFAULT_ADAPTIVE_MIN_SAMPLES);
    expect(adaptiveSampleCount(contourOf("M0 0 H100"))).toBe(DEFAULT_ADAPTIVE_MIN_SAMPLES);
  });

  it("returns the minimum for empty, zero-length and lone-moveto contours", () => {
    expect(adaptiveSampleCount({ segments: [], closed: false, degenerate: true })).toBe(
      DEFAULT_ADAPTIVE_MIN_SAMPLES,
    );
    expect(adaptiveSampleCount(contourOf("M5 5 L5 5 Z"))).toBe(DEFAULT_ADAPTIVE_MIN_SAMPLES);
    expect(adaptiveSampleCount(contourOf(DEGENERATE_PATH))).toBe(DEFAULT_ADAPTIVE_MIN_SAMPLES);
  });

  it("returns the minimum for a two-point ring", () => {
    expect(adaptiveSampleCount(polygon([[0, 0], [10, 10]]))).toBe(DEFAULT_ADAPTIVE_MIN_SAMPLES);
  });
});

describe("adaptiveSampleCount: curvature", () => {
  // Derivation for the pinned circle value: R = 50, tolerance 0.05 →
  // chord = sqrt(8 · 0.05 · 50) = sqrt(20) = 4.4721, perimeter = 2π·50 = 314.16
  // → 314.16 / 4.4721 = 70.25 → ceil = 71.
  it("derives the count from the sagitta relation for a circle", () => {
    expect(adaptiveSampleCount(circle(0, 0, 50))).toBe(71);
  });

  it("needs more points when the tolerance tightens", () => {
    const contour = circle(0, 0, 50);
    const loose = adaptiveSampleCount(contour, { tolerance: 0.5 });
    const standard = adaptiveSampleCount(contour, { tolerance: 0.05 });
    const tight = adaptiveSampleCount(contour, { tolerance: 0.005 });
    expect(loose).toBeLessThan(standard);
    expect(standard).toBeLessThan(tight);
  });

  it("needs more points for a larger shape at the same absolute tolerance", () => {
    const small = adaptiveSampleCount(circle(0, 0, 25));
    const large = adaptiveSampleCount(circle(0, 0, 50));
    expect(small).toBeGreaterThanOrEqual(DEFAULT_ADAPTIVE_MIN_SAMPLES);
    expect(large).toBeGreaterThan(small);
  });

  it("needs more points for a star than for a circle of the same perimeter", () => {
    const circleContour = circle(0, 0, 50);
    const targetPerimeter = perimeter(circleContour);

    const rawStar = polygon(starPoints(50, 20, 5));
    const scale = targetPerimeter / perimeter(rawStar);
    const star = polygon(starPoints(50 * scale, 20 * scale, 5));

    // Same perimeter, different curvature distribution.
    expect(perimeter(star)).toBeCloseTo(targetPerimeter, 6);
    const starCount = adaptiveSampleCount(star);
    const circleCount = adaptiveSampleCount(circleContour);
    expect(starCount).toBeGreaterThan(circleCount);
  });

  it("is deterministic", () => {
    const contour = polygon(starPoints(50, 20, 5));
    expect(adaptiveSampleCount(contour)).toBe(adaptiveSampleCount(contour));
  });
});

describe("adaptiveSampleCount: clamps and options", () => {
  it("clamps to maxSamples", () => {
    expect(adaptiveSampleCount(circle(0, 0, 50), { maxSamples: 32 })).toBe(32);
  });

  it("clamps to minSamples", () => {
    expect(adaptiveSampleCount(circle(0, 0, 50), { minSamples: 100 })).toBe(100);
  });

  it("rejects invalid options", () => {
    for (const tolerance of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => adaptiveSampleCount(circle(0, 0, 10), { tolerance })).toThrow(RangeError);
    }
    expect(() => adaptiveSampleCount(circle(0, 0, 10), { minSamples: 0 })).toThrow(RangeError);
    expect(() => adaptiveSampleCount(circle(0, 0, 10), { minSamples: 1.5 })).toThrow(RangeError);
    expect(() => adaptiveSampleCount(circle(0, 0, 10), { minSamples: 64, maxSamples: 32 })).toThrow(
      RangeError,
    );
  });
});
