import { describe, expect, it } from "vitest";

import { boundingBox, shapeBoundingBox } from "../src/measure/bounds";
import { centroid } from "../src/measure/centroid";
import { perimeter } from "../src/measure/perimeter";
import { circle, ellipse, polygon, rect } from "../src/primitives";
import { resampleContour } from "../src/sample/resample";
import { parsePathData, shapeFromContours } from "../src/shape";
import type { Contour } from "../src/types";
import {
  DEGENERATE_PATH,
  DONUT_PATH,
  REVERSED_CIRCLE_5,
  SQUARE_PATH,
  TRIANGLE_PATH,
} from "./fixtures/handwritten";

function contourOf(d: string): Contour {
  const contour = parsePathData(d).contours[0];
  if (contour === undefined) {
    throw new Error(`expected one contour in ${d}`);
  }
  return contour;
}

describe("perimeter", () => {
  it("measures a rectangle exactly", () => {
    expect(perimeter(contourOf(SQUARE_PATH))).toBe(400);
    expect(perimeter(rect(0, 0, 30, 20))).toBe(100);
  });

  it("matches the circle circumference within 0.1%", () => {
    const r = 12.5;
    const expected = 2 * Math.PI * r;
    expect(Math.abs(perimeter(circle(0, 0, r)) - expected) / expected).toBeLessThan(0.001);
  });

  it("agrees with the sampling arc length", () => {
    const contour = contourOf(DONUT_PATH);
    expect(perimeter(contour)).toBe(resampleContour(contour).arcLength);
    expect(perimeter(circle(0, 0, 10))).toBe(resampleContour(circle(0, 0, 10)).arcLength);
  });

  it("is zero for a degenerate contour", () => {
    expect(perimeter(contourOf(DEGENERATE_PATH))).toBe(0);
    expect(perimeter(contourOf("M5 5 L5 5 Z"))).toBe(0);
  });
});

describe("boundingBox", () => {
  it("matches a square exactly", () => {
    expect(boundingBox(contourOf(SQUARE_PATH))).toEqual({ minX: 0, minY: 0, maxX: 100, maxY: 100 });
  });

  it("is exact for a circle: the axis extremes are segment endpoints", () => {
    expect(boundingBox(circle(10, 20, 5))).toEqual({ minX: 5, minY: 15, maxX: 15, maxY: 25 });
    expect(boundingBox(ellipse(0, 0, 30, 10))).toEqual({ minX: -30, minY: -10, maxX: 30, maxY: 10 });
  });

  it("follows a cubic past its endpoints (solved extrema, not a chord sample)", () => {
    // The control points sit at y = -20; the curve peaks at y = -15 at t = 0.5.
    const contour = contourOf("M0 0 C0 -20 10 -20 10 0 Z");
    const box = boundingBox(contour);
    expect(box.minY).toBeCloseTo(-15, 12);
    expect(box.maxY).toBe(0);
    expect(box.minX).toBe(0);
    expect(box.maxX).toBe(10);
  });

  it("solves extrema on both axes", () => {
    // x bulges left (min -5), y bulges down (max 15) at different parameters.
    const box = boundingBox(contourOf("M0 0 C-10 5 5 25 10 20 L0 20 Z"));
    expect(box.minX).toBeLessThan(-1);
    expect(box.maxY).toBeGreaterThan(20);
  });

  it("returns the zero box for a degenerate contour", () => {
    expect(boundingBox(contourOf(DEGENERATE_PATH))).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
  });

  it("unions the contours of a shape", () => {
    const shape = shapeFromContours([circle(10, 10, 5), rect(40, 40, 10, 10)]);
    expect(shapeBoundingBox(shape)).toEqual({ minX: 5, minY: 5, maxX: 50, maxY: 50 });
  });

  it("ignores degenerate contours when unioning", () => {
    const shape = shapeFromContours([...parsePathData(DONUT_PATH).contours, ...parsePathData(DEGENERATE_PATH).contours]);
    expect(shapeBoundingBox(shape)).toEqual({ minX: 0, minY: 0, maxX: 20, maxY: 20 });
    expect(shapeBoundingBox({ contours: [] })).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
  });
});

describe("centroid", () => {
  it("is the centre of a square", () => {
    const [x, y] = centroid(contourOf(SQUARE_PATH));
    expect(x).toBeCloseTo(50, 9);
    expect(y).toBeCloseTo(50, 9);
  });

  it("is the centre of a circle and an ellipse", () => {
    const [cx, cy] = centroid(circle(7, -3, 20));
    expect(cx).toBeCloseTo(7, 6);
    expect(cy).toBeCloseTo(-3, 6);
    const [ex, ey] = centroid(ellipse(-4, 6, 30, 10));
    expect(ex).toBeCloseTo(-4, 6);
    expect(ey).toBeCloseTo(6, 6);
  });

  it("is area weighted, so the centroid of a triangle is not the vertex mean of a rectangle", () => {
    const [x, y] = centroid(contourOf(TRIANGLE_PATH));
    // vertices (0,0), (10,0), (5,8) -> (5, 8/3)
    expect(x).toBeCloseTo(5, 9);
    expect(y).toBeCloseTo(8 / 3, 9);
  });

  it("gives the geometric centre of a hole contour as well", () => {
    const holeContour = parsePathData(DONUT_PATH).contours[1]!;
    expect(holeContour.segments.length).toBeGreaterThan(0);
    const [x, y] = centroid(holeContour);
    expect(x).toBeCloseTo(10, 9);
    expect(y).toBeCloseTo(10, 9);
    expect(centroid(contourOf(REVERSED_CIRCLE_5))[0]).toBeCloseTo(0, 6);
  });

  it("is finite for degenerate contours", () => {
    const [x, y] = centroid(contourOf(DEGENERATE_PATH));
    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
    expect([x, y]).toEqual([0, 0]);

    const [zx, zy] = centroid(contourOf("M5 5 L5 5 Z"));
    expect(zx).toBeCloseTo(5, 12);
    expect(zy).toBeCloseTo(5, 12);
  });

  it("follows the area of an asymmetric polygon", () => {
    const lShape = polygon([
      [0, 0],
      [30, 0],
      [30, 10],
      [10, 10],
      [10, 30],
      [0, 30],
    ]);
    const [x, y] = centroid(lShape);
    // symmetric about the diagonal, so both coordinates are equal and < 15
    expect(x).toBeCloseTo(y, 9);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(15);
  });
});
