/**
 * Area-weighted centroid (M2-07).
 *
 * Exact for cubics, like `signedArea`: the first moments
 * `∬x dA = ½∮x²dy` and `∬y dA = −½∮y²dx` are integrated in closed form per
 * segment with an 8-point Gauss–Legendre rule, which is exact up to degree 15 —
 * and `x(t)²·y′(t)` is only degree 8. A flattening-based centroid would drift
 * by ~1e-5 on a circle because adaptive chord lengths break the shape's
 * symmetry; the moment form does not.
 *
 * The denominator is the same `∮(x dy − y dx)` sum that `signedArea` reports, so
 * area and centroid always agree, including for open contours (which are both
 * measured over their listed segments).
 *
 * Degenerate contours have no area; they fall back to the mean of their outline,
 * which stays finite. M2-10's fallback relies on that.
 */

import { flattenContour, piecesToPolyline } from "../internal/pieces";
import type { Contour, Point } from "../types";
import { boundingBox } from "./bounds";

/**
 * Positive nodes of the 8-point Gauss–Legendre rule on [-1, 1].
 * The rule is symmetric, so the negative nodes are the same values negated.
 */
const GAUSS_NODES: readonly number[] = [
  0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363,
];

/** Weights matching `GAUSS_NODES` (each used twice, mirrored). */
const GAUSS_WEIGHTS: readonly number[] = [
  0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763,
];

/** Relative area below which a contour counts as degenerate for centroiding. */
const AREA_EPSILON: number = 1e-12;

interface Moments {
  /** `∮(x dy − y dx)`, i.e. twice the signed area. */
  area2: number;
  /** `∮x² dy`. */
  x2dy: number;
  /** `∮y² dx`. */
  y2dx: number;
}

/** Adds one parametric segment (a cubic; lines are collinear cubics). */
function accumulateSegment(
  moments: Moments,
  p0: Point,
  c1: Point,
  c2: Point,
  p3: Point,
): void {
  for (let k = 0; k < GAUSS_NODES.length; k += 1) {
    const node = GAUSS_NODES[k] ?? 0;
    const weight = GAUSS_WEIGHTS[k] ?? 0;
    for (let mirror = 0; mirror < 2; mirror += 1) {
      const t = 0.5 * (1 + (mirror === 0 ? node : -node));
      const w = 0.5 * weight;
      const mt = 1 - t;
      const b0 = mt * mt * mt;
      const b1 = 3 * mt * mt * t;
      const b2 = 3 * mt * t * t;
      const b3 = t * t * t;

      const x = b0 * p0[0] + b1 * c1[0] + b2 * c2[0] + b3 * p3[0];
      const y = b0 * p0[1] + b1 * c1[1] + b2 * c2[1] + b3 * p3[1];
      const dx = 3 * (mt * mt * (c1[0] - p0[0]) + 2 * mt * t * (c2[0] - c1[0]) + t * t * (p3[0] - c2[0]));
      const dy = 3 * (mt * mt * (c1[1] - p0[1]) + 2 * mt * t * (c2[1] - c1[1]) + t * t * (p3[1] - c2[1]));

      moments.area2 += w * (x * dy - y * dx);
      moments.x2dy += w * x * x * dy;
      moments.y2dx += w * y * y * dx;
    }
  }
}

function accumulateLine(moments: Moments, p0: Point, p3: Point): void {
  accumulateSegment(
    moments,
    p0,
    [p0[0] + (p3[0] - p0[0]) / 3, p0[1] + (p3[1] - p0[1]) / 3],
    [p0[0] + ((p3[0] - p0[0]) * 2) / 3, p0[1] + ((p3[1] - p0[1]) * 2) / 3],
    p3,
  );
}

/** Mean of the contour's error-bounded outline. */
function outlineMean(contour: Contour): Point {
  const polyline = piecesToPolyline(flattenContour(contour).pieces);
  const count = polyline.length / 2;
  if (count === 0) {
    return [0, 0];
  }
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < count; i += 1) {
    sumX += polyline[i * 2] ?? 0;
    sumY += polyline[i * 2 + 1] ?? 0;
  }
  return [sumX / count, sumY / count];
}

/**
 * Centroid of the region bounded by a contour.
 *
 * Returns `[0, 0]` for a contour with no segments; a zero-area contour returns
 * the mean of its outline instead of dividing by zero.
 */
export function centroid(contour: Contour): Point {
  const moments: Moments = { area2: 0, x2dy: 0, y2dx: 0 };
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  let hasPoint = false;

  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
        current = segment.to;
        start = segment.to;
        hasPoint = true;
        break;
      case "L":
        if (hasPoint) {
          accumulateLine(moments, current, segment.to);
        }
        current = segment.to;
        hasPoint = true;
        break;
      case "C":
        if (hasPoint) {
          accumulateSegment(moments, current, segment.c1, segment.c2, segment.to);
        }
        current = segment.to;
        hasPoint = true;
        break;
      case "Z":
        if (hasPoint) {
          accumulateLine(moments, current, start);
        }
        current = start;
        break;
    }
  }

  const box = boundingBox(contour);
  const diagonal = Math.hypot(box.maxX - box.minX, box.maxY - box.minY);
  if (!(Math.abs(moments.area2) > 2 * AREA_EPSILON * diagonal * diagonal)) {
    return outlineMean(contour);
  }

  return [moments.x2dy / moments.area2, -moments.y2dx / moments.area2];
}
