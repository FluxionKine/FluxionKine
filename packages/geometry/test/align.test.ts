import { describe, expect, it } from "vitest";

import { alignContours } from "../src/align/align";
import { signedAreaOfPoints } from "../src/measure/area";
import { resampleContour } from "../src/sample/resample";
import { parsePathData } from "../src/shape";
import type { SampledContour } from "../src/types";
import {
  CIRCLE_TO_SQUARE,
  DONUT_PAIR,
  MULTI_TO_MULTI,
  TRIANGLE_TO_STAR,
} from "./fixtures/pairs";

function sampleOf(d: string, samples: number = 64, index: number = 0): SampledContour {
  const contour = parsePathData(d).contours[index];
  if (contour === undefined) {
    throw new Error(`expected a contour at index ${index}`);
  }
  return resampleContour(contour, { samples });
}

/** Shifts the start point forward by `k` points. */
function rotate(sample: SampledContour, k: number): SampledContour {
  const count = sample.points.length / 2;
  const points = new Float64Array(sample.points.length);
  for (let i = 0; i < count; i += 1) {
    const j = (i + k) % count;
    points[i * 2] = sample.points[j * 2] ?? 0;
    points[i * 2 + 1] = sample.points[j * 2 + 1] ?? 0;
  }
  return {
    points,
    signedArea: signedAreaOfPoints(points),
    arcLength: sample.arcLength,
    degenerate: sample.degenerate,
  };
}

/** Reverses the winding, keeping index 0 in place. */
function reverse(sample: SampledContour): SampledContour {
  const count = sample.points.length / 2;
  const points = new Float64Array(sample.points.length);
  for (let i = 0; i < count; i += 1) {
    const j = (count - i) % count;
    points[i * 2] = sample.points[j * 2] ?? 0;
    points[i * 2 + 1] = sample.points[j * 2 + 1] ?? 0;
  }
  return {
    points,
    signedArea: signedAreaOfPoints(points),
    arcLength: sample.arcLength,
    degenerate: sample.degenerate,
  };
}

function expectSamePoints(actual: Float64Array, expected: Float64Array, tolerance: number = 1e-9): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < actual.length; i += 1) {
    expect(Math.abs((actual[i] ?? 0) - (expected[i] ?? 0))).toBeLessThan(tolerance);
  }
}

function squaredDistance(a: SampledContour, b: SampledContour): number {
  let sum = 0;
  for (let i = 0; i < a.points.length; i += 1) {
    const delta = (a.points[i] ?? 0) - (b.points[i] ?? 0);
    sum += delta * delta;
  }
  return sum;
}

describe("alignContours: identity", () => {
  it("leaves an identical contour untouched", () => {
    const star = sampleOf(TRIANGLE_TO_STAR.to);
    const result = alignContours(star, star);
    expect(result.offset).toBe(0);
    expect(result.reversed).toBe(false);
    expect(result.error).toBe(0);
    expectSamePoints(result.points, star.points);
  });

  it("reports the winding of the aligned points", () => {
    const star = sampleOf(TRIANGLE_TO_STAR.to);
    const result = alignContours(star, star);
    expect(result.signedArea).toBe(star.signedArea);
  });
});

describe("alignContours: cyclic offsets", () => {
  it("recovers the original start point after a rotation by k", () => {
    const star = sampleOf(TRIANGLE_TO_STAR.to);
    const count = star.points.length / 2;
    for (const k of [1, 7, 32, count - 1]) {
      const rotated = rotate(star, k);
      const result = alignContours(star, rotated);
      expect(result.reversed).toBe(false);
      expect(result.offset).toBe((count - k) % count);
      expect(result.error).toBeLessThan(1e-18);
      expectSamePoints(result.points, star.points, 1e-12);
    }
  });

  it("aligns a rotated square (a symmetric shape) to zero error", () => {
    const square = sampleOf(CIRCLE_TO_SQUARE.to);
    const rotated = rotate(square, 20);
    const result = alignContours(square, rotated);
    expect(result.error).toBe(0);
    expectSamePoints(result.points, square.points, 1e-12);
  });

  it("beats the unaligned placement", () => {
    const star = sampleOf(TRIANGLE_TO_STAR.to);
    const rotated = rotate(star, 9);
    const unaligned = squaredDistance(star, rotated);
    const result = alignContours(star, rotated);
    expect(result.error).toBeLessThan(unaligned);
    expect(result.error).toBeLessThan(1e-18);
  });
});

describe("alignContours: winding", () => {
  it("reverses an opposite winding so both contours agree", () => {
    const star = sampleOf(TRIANGLE_TO_STAR.to);
    const flipped = reverse(star);
    expect(Math.sign(flipped.signedArea)).toBe(-Math.sign(star.signedArea));

    const result = alignContours(star, flipped);
    expect(result.reversed).toBe(true);
    expect(Math.sign(result.signedArea)).toBe(Math.sign(star.signedArea));
    expect(result.error).toBeLessThan(1e-18);
    expectSamePoints(result.points, star.points, 1e-12);
  });

  it("keeps an already matching winding without reversing", () => {
    const square = sampleOf(CIRCLE_TO_SQUARE.to);
    const other = sampleOf(CIRCLE_TO_SQUARE.from);
    const result = alignContours(square, other);
    expect(result.reversed).toBe(false);
    expect(Math.sign(result.signedArea)).toBe(Math.sign(square.signedArea));
  });

  it("gives every fixture pair the same winding on both sides", () => {
    for (const fixture of [CIRCLE_TO_SQUARE, TRIANGLE_TO_STAR, DONUT_PAIR, MULTI_TO_MULTI]) {
      const fromShape = parsePathData(fixture.from);
      const toShape = parsePathData(fixture.to);
      const fromCount = fromShape.contours.length;
      const toCount = toShape.contours.length;
      for (let i = 0; i < Math.min(fromCount, toCount); i += 1) {
        const from = resampleContour(fromShape.contours[i]!, { samples: 32 });
        const to = resampleContour(toShape.contours[i]!, { samples: 32 });
        const result = alignContours(from, to);
        expect(Math.sign(result.signedArea)).toBe(Math.sign(from.signedArea));
      }
    }
  });
});

describe("alignContours: edge cases", () => {
  it("rejects mismatched point counts", () => {
    const star = sampleOf(TRIANGLE_TO_STAR.to, 32);
    const square = sampleOf(CIRCLE_TO_SQUARE.to, 64);
    expect(() => alignContours(star, square)).toThrow(RangeError);
  });

  it("handles degenerate contours without NaN", () => {
    const degenerate = sampleOf("M35.9,32.5");
    const result = alignContours(degenerate, degenerate);
    expect(result.points.length).toBe(degenerate.points.length);
    expect(result.points.some((value) => Number.isNaN(value))).toBe(false);
    expect(result.signedArea).toBe(0);
  });

  it("handles a single-point contour", () => {
    const single: SampledContour = {
      points: Float64Array.from([1, 2]),
      signedArea: 0,
      arcLength: 0,
      degenerate: true,
    };
    const result = alignContours(single, single);
    expect(Array.from(result.points)).toEqual([1, 2]);
    expect(result.error).toBe(0);
  });
});
