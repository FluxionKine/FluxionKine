import { describe, expect, it } from "vitest";

import { ARC_LENGTH_TOLERANCE, DEFAULT_SAMPLES, resampleContour, resampleShape } from "../src/sample/resample";
import { signedAreaOfPoints } from "../src/measure/area";
import { circle, rect } from "../src/primitives";
import { parsePathData, shapeFromContours } from "../src/shape";
import type { Contour, Point } from "../src/types";
import { DEGENERATE_PATH, DONUT_PATH, REVERSED_CIRCLE_5, SQUARE_PATH } from "./fixtures/handwritten";

function contourOf(d: string): Contour {
  const contour = parsePathData(d).contours[0];
  if (contour === undefined) {
    throw new Error(`expected one contour in ${d}`);
  }
  return contour;
}

function evaluateCubic(p0: Point, c1: Point, c2: Point, p3: Point, t: number): Point {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0],
    a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1],
  ];
}

/** High-resolution chord length used as the reference for the error bound. */
function referenceLength(contour: Contour, stepsPerCubic: number): number {
  let total = 0;
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  const addLine = (to: Point): void => {
    total += Math.hypot(to[0] - current[0], to[1] - current[1]);
    current = to;
  };
  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
        current = segment.to;
        start = segment.to;
        break;
      case "L":
        addLine(segment.to);
        break;
      case "C": {
        const from = current;
        let previous = from;
        for (let k = 1; k <= stepsPerCubic; k += 1) {
          const point = evaluateCubic(from, segment.c1, segment.c2, segment.to, k / stepsPerCubic);
          total += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
          previous = point;
        }
        current = segment.to;
        break;
      }
      case "Z":
        addLine(start);
        break;
    }
  }
  return total;
}

function pointAt(sample: { points: Float64Array }, index: number): Point {
  return [sample.points[index * 2] ?? Number.NaN, sample.points[index * 2 + 1] ?? Number.NaN];
}

describe("resampleContour: shape of the output", () => {
  it("defaults to 64 points", () => {
    expect(DEFAULT_SAMPLES).toBe(64);
    const sample = resampleContour(contourOf(SQUARE_PATH));
    expect(sample.points).toBeInstanceOf(Float64Array);
    expect(sample.points).toHaveLength(128);
    expect(sample.degenerate).toBe(false);
  });

  it("honours a custom point count", () => {
    expect(resampleContour(contourOf(SQUARE_PATH), { samples: 8 }).points).toHaveLength(16);
    expect(resampleContour(contourOf(SQUARE_PATH), { samples: 1 }).points).toHaveLength(2);
    expect(resampleContour(contourOf(SQUARE_PATH), { samples: 256 }).points).toHaveLength(512);
  });

  it("rejects a non-positive or fractional count", () => {
    for (const samples of [0, -1, 1.5, Number.NaN]) {
      expect(() => resampleContour(contourOf(SQUARE_PATH), { samples })).toThrow(RangeError);
    }
  });

  it("starts at the contour's start point", () => {
    const sample = resampleContour(contourOf("M3 4 H13 V14 H3 Z"), { samples: 4 });
    expect(pointAt(sample, 0)).toEqual([3, 4]);
  });
});

describe("resampleContour: equal spacing", () => {
  it("spaces 64 points evenly around a square", () => {
    const sample = resampleContour(contourOf("M0 0 H10 V10 H0 Z"));
    // perimeter 40 / 64 = 0.625, and 64 divides each side into 16 points
    const count = sample.points.length / 2;
    for (let i = 0; i < count; i += 1) {
      const from = pointAt(sample, i);
      const to = pointAt(sample, (i + 1) % count);
      expect(Math.hypot(to[0] - from[0], to[1] - from[1])).toBeCloseTo(0.625, 10);
    }
  });

  it("keeps every point on the square boundary", () => {
    const sample = resampleContour(contourOf("M0 0 H10 V10 H0 Z"));
    for (let i = 0; i < sample.points.length / 2; i += 1) {
      const [x, y] = pointAt(sample, i);
      expect(Math.min(Math.abs(x), Math.abs(x - 10)) < 1e-9 || Math.min(Math.abs(y), Math.abs(y - 10)) < 1e-9).toBe(true);
    }
  });
});

describe("resampleContour: arc length accuracy", () => {
  it("is exact for straight contours", () => {
    expect(resampleContour(contourOf("M0 0 H10 V10 H0 Z")).arcLength).toBe(40);
    expect(resampleContour(rect(0, 0, 30, 20)).arcLength).toBe(100);
  });

  it("includes the closing edge of a closed contour", () => {
    const open = resampleContour(contourOf("M0 0 H10 V10"));
    expect(open.arcLength).toBeCloseTo(20, 9);
    const closed = resampleContour(contourOf("M0 0 H10 V10 Z"));
    expect(closed.arcLength).toBeCloseTo(20 + Math.hypot(10, 10), 9);
  });

  it("stays within ARC_LENGTH_TOLERANCE of a dense reference for a circle", () => {
    const contour = circle(0, 0, 20);
    const sample = resampleContour(contour, { samples: 64 });
    const reference = referenceLength(contour, 4000);
    const relative = Math.abs(sample.arcLength - reference) / reference;
    expect(relative).toBeLessThan(2 * ARC_LENGTH_TOLERANCE);
    // the task card requires < 0.1 % of the perimeter
    expect(relative).toBeLessThan(0.001);
  });

  it("stays within ARC_LENGTH_TOLERANCE of a dense reference for a mixed path", () => {
    const contour = contourOf("M0 0 C10 -20 40 -20 50 0 Q60 20 70 0 Z");
    const sample = resampleContour(contour);
    const reference = referenceLength(contour, 4000);
    expect(Math.abs(sample.arcLength - reference) / reference).toBeLessThan(2 * ARC_LENGTH_TOLERANCE);
  });

  it("approximates the circumference of a circle within 0.1%", () => {
    const r = 12.5;
    const sample = resampleContour(circle(0, 0, r), { samples: 128 });
    expect(Math.abs(sample.arcLength - 2 * Math.PI * r) / (2 * Math.PI * r)).toBeLessThan(0.001);
  });
});

describe("resampleContour: geometry of the samples", () => {
  it("keeps every circle sample within 0.5% of the radius", () => {
    const cx = -3;
    const cy = 8;
    const r = 20;
    const sample = resampleContour(circle(cx, cy, r), { samples: 64 });
    for (let i = 0; i < sample.points.length / 2; i += 1) {
      const [x, y] = pointAt(sample, i);
      expect(Math.abs(Math.hypot(x - cx, y - cy) - r) / r).toBeLessThan(0.005);
    }
  });

  it("reports a positive signed area for a clockwise contour", () => {
    const sample = resampleContour(circle(0, 0, 10), { samples: 64 });
    expect(sample.signedArea).toBeGreaterThan(0);
    expect(Math.abs(sample.signedArea - Math.PI * 100) / (Math.PI * 100)).toBeLessThan(0.005);
    expect(sample.signedArea).toBeCloseTo(signedAreaOfPoints(sample.points), 9);
  });

  it("reports a negative signed area for a counter-clockwise contour", () => {
    const sample = resampleContour(contourOf(REVERSED_CIRCLE_5), { samples: 64 });
    expect(sample.signedArea).toBeLessThan(0);
    expect(Math.abs(sample.signedArea + Math.PI * 25) / (Math.PI * 25)).toBeLessThan(0.005);
  });
});

describe("resampleContour: degenerate contours", () => {
  it("repeats one position for a lone moveto and never produces NaN", () => {
    const sample = resampleContour(contourOf(DEGENERATE_PATH));
    expect(sample.degenerate).toBe(true);
    expect(sample.points).toHaveLength(128);
    expect(sample.arcLength).toBe(0);
    expect(sample.signedArea).toBe(0);
    const [x, y] = pointAt(sample, 0);
    for (let i = 0; i < 64; i += 1) {
      const [px, py] = pointAt(sample, i);
      expect(px).toBe(x);
      expect(py).toBe(y);
      expect(Number.isFinite(px)).toBe(true);
      expect(Number.isFinite(py)).toBe(true);
    }
  });

  it("repeats the start point for a zero-length contour with segments", () => {
    const sample = resampleContour(contourOf("M5 5 L5 5 Z"));
    expect(sample.degenerate).toBe(true);
    for (let i = 0; i < 64; i += 1) {
      expect(pointAt(sample, i)).toEqual([5, 5]);
    }
    expect(sample.arcLength).toBe(0);
  });

  it("never emits NaN for any sample of a degenerate shape", () => {
    const sample = resampleContour(contourOf("M0 0 Z"), { samples: 3 });
    expect(sample.points.some((value) => Number.isNaN(value))).toBe(false);
  });
});

describe("resampleShape", () => {
  it("resamples every contour in order", () => {
    const shape = parsePathData(DONUT_PATH);
    const samples = resampleShape(shape, { samples: 32 });
    expect(samples).toHaveLength(2);
    expect(samples[0]!.signedArea).toBeGreaterThan(0);
    expect(samples[1]!.signedArea).toBeLessThan(0);
    expect(samples[0]!.points).toHaveLength(64);
  });

  it("flags degenerate contours one by one", () => {
    const shape = shapeFromContours([...parsePathData(DONUT_PATH).contours, ...parsePathData(DEGENERATE_PATH).contours]);
    const samples = resampleShape(shape);
    expect(samples.map((sample) => sample.degenerate)).toEqual([false, false, true]);
  });

  it("uses the default sample count", () => {
    expect(resampleShape(parsePathData(SQUARE_PATH))[0]!.points).toHaveLength(DEFAULT_SAMPLES * 2);
  });
});
