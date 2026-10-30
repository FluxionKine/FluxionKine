import { describe, expect, it } from "vitest";

import { signedArea, signedAreaOfPoints } from "../src/measure/area";
import { circle } from "../src/primitives";
import { parsePathData } from "../src/shape";
import type { Contour, Point } from "../src/types";
import { DONUT_PATH, SQUARE_PATH } from "./fixtures/handwritten";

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

/** Flattens a contour into an interleaved polygon. */
function flatten(contour: Contour, stepsPerCubic: number): Float64Array {
  const coordinates: number[] = [];
  let current: Point = [0, 0];
  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
        current = segment.to;
        coordinates.push(current[0], current[1]);
        break;
      case "L":
        current = segment.to;
        coordinates.push(current[0], current[1]);
        break;
      case "C":
        for (let k = 1; k <= stepsPerCubic; k += 1) {
          const point = evaluateCubic(current, segment.c1, segment.c2, segment.to, k / stepsPerCubic);
          coordinates.push(point[0], point[1]);
        }
        current = segment.to;
        break;
      case "Z":
        break;
    }
  }
  return Float64Array.from(coordinates);
}

describe("signedArea", () => {
  it("is positive for a clockwise contour in y-down space", () => {
    expect(signedArea(contourOf(SQUARE_PATH))).toBe(10000);
  });

  it("is negative for the same square wound the other way", () => {
    expect(signedArea(contourOf("M0 0 V100 H100 V0 Z"))).toBe(-10000);
  });

  it("matches the polygon area of the donut contours", () => {
    const contours = parsePathData(DONUT_PATH).contours;
    expect(contours).toHaveLength(2);
    expect(signedArea(contours[0]!)).toBe(400);
    expect(signedArea(contours[1]!)).toBe(-100);
  });

  it("measures a circle within 0.1% of pi r squared", () => {
    const r = 25;
    const area = signedArea(circle(0, 0, r));
    expect(area).toBeGreaterThan(0);
    expect(Math.abs(area - Math.PI * r * r) / (Math.PI * r * r)).toBeLessThan(0.001);
  });

  it("returns 0 for empty and degenerate contours", () => {
    expect(signedArea({ segments: [], closed: false, degenerate: true })).toBe(0);
    expect(signedArea(contourOf("M35.9 32.5"))).toBe(0);
    expect(signedArea(contourOf("M5 5 L5 5 Z"))).toBe(0);
  });

  it("closes an open contour implicitly", () => {
    // M(0,0) -> L(10,0) -> L(10,10): the shoelace sum closes back to the origin.
    expect(signedArea(contourOf("M0 0 H10 V10"))).toBe(50);
  });

  it("treats a straight cubic exactly like the line it lies on", () => {
    // Side-3 square whose edges are cubics with controls at 1/3 and 2/3.
    const cubicSquare: Contour = {
      segments: [
        { type: "M", to: [0, 0] },
        { type: "C", c1: [1, 0], c2: [2, 0], to: [3, 0] },
        { type: "C", c1: [3, 1], c2: [3, 2], to: [3, 3] },
        { type: "C", c1: [2, 3], c2: [1, 3], to: [0, 3] },
        { type: "C", c1: [0, 2], c2: [0, 1], to: [0, 0] },
        { type: "Z" },
      ],
      closed: true,
      degenerate: false,
    };
    expect(signedArea(cubicSquare)).toBeCloseTo(9, 12);
  });

  it("agrees with a dense flattening of a curved contour", () => {
    // Deliberately asymmetric so the two bows cannot cancel out.
    const contour = contourOf("M0 0 C10 -20 40 -20 50 0 Q60 20 70 0 Z");
    const exact = signedArea(contour);
    expect(Math.abs(exact)).toBeGreaterThan(100);
    const dense = signedAreaOfPoints(flatten(contour, 2048));
    expect(Math.abs(exact - dense) / Math.abs(exact)).toBeLessThan(1e-6);
  });
});

describe("signedAreaOfPoints", () => {
  it("measures a clockwise ring as positive", () => {
    const square = Float64Array.from([0, 0, 100, 0, 100, 100, 0, 100]);
    expect(signedAreaOfPoints(square)).toBe(10000);
    expect(signedAreaOfPoints(Float64Array.from([0, 0, 0, 100, 100, 100, 100, 0]))).toBe(-10000);
  });

  it("accepts plain arrays as well", () => {
    expect(signedAreaOfPoints([0, 0, 10, 0, 10, 10, 0, 10])).toBe(100);
  });

  it("returns 0 below three points", () => {
    expect(signedAreaOfPoints(Float64Array.from([]))).toBe(0);
    expect(signedAreaOfPoints(Float64Array.from([1, 2, 3, 4]))).toBe(0);
  });
});
