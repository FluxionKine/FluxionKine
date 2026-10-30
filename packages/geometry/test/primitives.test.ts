import { describe, expect, it } from "vitest";

import { KAPPA, circle, ellipse, line, polygon, polyline, rect } from "../src/primitives";
import type { Contour, Point, Segment } from "../src/types";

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

/** Evaluates every segment of a contour into points (curves are subdivided). */
function trace(contour: Contour, perCubic: number = 8): Point[] {
  const points: Point[] = [];
  let current: Point = [0, 0];
  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
      case "L":
        current = segment.to;
        points.push(current);
        break;
      case "C":
        for (let k = 1; k <= perCubic; k += 1) {
          points.push(evaluateCubic(current, segment.c1, segment.c2, segment.to, k / perCubic));
        }
        current = segment.to;
        break;
      case "Z":
        break;
    }
  }
  return points;
}

function cubicSegments(contour: Contour): readonly Segment[] {
  return contour.segments.filter((segment) => segment.type === "C");
}

describe("KAPPA", () => {
  it("is the quarter-circle magic constant from the task card", () => {
    expect(KAPPA).toBe(0.5522847498);
    expect(KAPPA).toBeCloseTo((4 / 3) * Math.tan(Math.PI / 8), 9);
  });
});

describe("circle", () => {
  it("is four cubics starting at the top point and running clockwise", () => {
    const contour = circle(10, 20, 5);
    expect(contour.closed).toBe(true);
    expect(contour.degenerate).toBe(false);
    expect(contour.segments).toHaveLength(6);
    expect(contour.segments[0]).toEqual({ type: "M", to: [10, 15] });
    const first = contour.segments[1];
    expect(first?.type).toBe("C");
    if (first?.type === "C") {
      expect(first.to).toEqual([15, 20]);
      // control points of the top -> right quarter
      expect(first.c1[0]).toBeCloseTo(10 + 5 * KAPPA, 12);
      expect(first.c1[1]).toBe(15);
      expect(first.c2[0]).toBe(15);
      expect(first.c2[1]).toBeCloseTo(20 - 5 * KAPPA, 12);
      // the midpoint of the first quarter is up and to the right => clockwise
      const middle = evaluateCubic([10, 15], first.c1, first.c2, first.to, 0.5);
      expect(middle[0]).toBeGreaterThan(10);
      expect(middle[1]).toBeLessThan(20);
    }
    expect(contour.segments[5]).toEqual({ type: "Z" });
  });

  it("keeps every sampled point within 0.5% of the radius", () => {
    const cx = 3;
    const cy = -7;
    const r = 40;
    const points = trace(circle(cx, cy, r), 16);
    let worst = 0;
    for (const point of points) {
      const distance = Math.hypot(point[0] - cx, point[1] - cy);
      worst = Math.max(worst, Math.abs(distance - r) / r);
    }
    expect(worst).toBeLessThan(0.005);
    // the cubic approximation itself is far better than the acceptance bound
    expect(worst).toBeLessThan(0.0005);
  });

  it("has four cubic segments", () => {
    expect(cubicSegments(circle(0, 0, 1))).toHaveLength(4);
  });
});

describe("ellipse", () => {
  it("satisfies the implicit ellipse equation within 0.1%", () => {
    const cx = -4;
    const cy = 6;
    const rx = 30;
    const ry = 12;
    const points = trace(ellipse(cx, cy, rx, ry), 16);
    let worst = 0;
    for (const point of points) {
      const value = ((point[0] - cx) / rx) ** 2 + ((point[1] - cy) / ry) ** 2;
      worst = Math.max(worst, Math.abs(value - 1));
    }
    expect(worst).toBeLessThan(0.001);
  });

  it("starts at the top of the major axis and is closed", () => {
    const contour = ellipse(0, 0, 20, 10);
    expect(contour.segments[0]).toEqual({ type: "M", to: [0, -10] });
    expect(contour.closed).toBe(true);
  });
});

describe("rect", () => {
  it("is four lines on the corners when not rounded", () => {
    const contour = rect(2, 3, 10, 20);
    expect(contour.closed).toBe(true);
    expect(contour.segments).toEqual([
      { type: "M", to: [2, 3] },
      { type: "L", to: [12, 3] },
      { type: "L", to: [12, 23] },
      { type: "L", to: [2, 23] },
      { type: "Z" },
    ]);
  });

  it("uses four cubic corners when rounded, without arcs", () => {
    const contour = rect(0, 0, 100, 50, 10);
    expect(cubicSegments(contour)).toHaveLength(4);
    expect(contour.segments).toHaveLength(10);
    expect(contour.segments[0]).toEqual({ type: "M", to: [10, 0] });
    // the first rounded corner ends where the right edge starts
    const firstCorner = contour.segments[2];
    expect(firstCorner?.type).toBe("C");
    if (firstCorner?.type === "C") {
      expect(firstCorner.to).toEqual([100, 10]);
    }
    for (const point of trace(contour, 8)) {
      expect(point[0]).toBeGreaterThanOrEqual(-1e-9);
      expect(point[0]).toBeLessThanOrEqual(100 + 1e-9);
      expect(point[1]).toBeGreaterThanOrEqual(-1e-9);
      expect(point[1]).toBeLessThanOrEqual(50 + 1e-9);
    }
  });

  it("uses rx for both radii when ry is omitted", () => {
    const contour = rect(0, 0, 100, 50, 10);
    const corner = contour.segments[2];
    if (corner?.type === "C") {
      expect(corner.to).toEqual([100, 10]);
    }
  });

  it("clamps the corner radii to half the rectangle", () => {
    const contour = rect(0, 0, 10, 10, 100, 100);
    expect(contour.segments[0]).toEqual({ type: "M", to: [5, 0] });
    const points = trace(contour, 8);
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.max(...xs)).toBeLessThanOrEqual(10 + 1e-9);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.max(...ys)).toBeLessThanOrEqual(10 + 1e-9);
  });

  it("falls back to a sharp rectangle when only one radius is zero", () => {
    expect(cubicSegments(rect(0, 0, 10, 10, 0, 4))).toHaveLength(0);
  });

  it("never produces NaN for negative or non-finite sizes", () => {
    for (const contour of [
      rect(0, 0, -10, 10),
      rect(0, 0, 10, -10),
      rect(0, 0, Number.NaN, 10),
      rect(0, 0, 10, 10, -5, -5),
      circle(0, 0, -1),
    ]) {
      for (const point of trace(contour, 4)) {
        expect(Number.isFinite(point[0])).toBe(true);
        expect(Number.isFinite(point[1])).toBe(true);
      }
    }
  });
});

describe("polygon and polyline", () => {
  const points: Point[] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];

  it("keeps exactly the input points for a polygon", () => {
    const contour = polygon(points);
    const endpoints = contour.segments.flatMap((segment) => (segment.type === "M" || segment.type === "L" ? [segment.to] : []));
    expect(endpoints).toHaveLength(points.length);
    expect(endpoints).toEqual(points);
    expect(contour.closed).toBe(true);
    expect(contour.segments.at(-1)).toEqual({ type: "Z" });
  });

  it("leaves a polyline open", () => {
    const contour = polyline(points);
    expect(contour.closed).toBe(false);
    expect(contour.degenerate).toBe(false);
    expect(contour.segments.some((segment) => segment.type === "Z")).toBe(false);
    expect(contour.segments).toHaveLength(points.length);
  });

  it("returns degenerate empty contours for too few points", () => {
    expect(polygon([]).degenerate).toBe(true);
    expect(polygon([[1, 1]]).degenerate).toBe(true);
    expect(polygon([[1, 1]]).segments).toEqual([]);
    expect(polyline([]).degenerate).toBe(true);
    expect(polyline([[1, 1]]).degenerate).toBe(true);
  });
});

describe("line", () => {
  it("is an open two-point contour", () => {
    const contour = line(1, 2, 3, 4);
    expect(contour.closed).toBe(false);
    expect(contour.segments).toEqual([
      { type: "M", to: [1, 2] },
      { type: "L", to: [3, 4] },
    ]);
  });
});
