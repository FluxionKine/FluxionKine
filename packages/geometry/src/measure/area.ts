/**
 * Signed area (M2-05).
 *
 * Positive means clockwise in SVG's y-down space, matching the `Contour` and
 * `SampledContour` docs: the outer contour of a nonzero-filled shape is
 * clockwise, a hole is counter-clockwise.
 *
 * Straight segments use the shoelace term directly. Cubic segments use the
 * closed form of the same Green's-theorem integral
 * `½ ∮ (x dy − y dx)`, so curved contours are measured exactly instead of being
 * flattened first — no sampling error enters an area measurement.
 */

import type { Contour, Point } from "../types";

/**
 * `(3/2) · (1/60)`: the closed-form factor for a cubic Bézier's contribution.
 *
 * Derived from `½ ∫₀¹ (x·y′ − y·x′) dt` with the degree-3 Bernstein basis; the
 * nine basis integrals collapse to the three integer-weighted cross products in
 * `cubicArea`.
 */
const CUBIC_AREA_FACTOR: number = 1 / 40;

/**
 * Signed area of a polygonal ring given as interleaved `[x0, y0, x1, y1, …]`.
 *
 * The ring is closed implicitly. Fewer than three points have no area.
 */
export function signedAreaOfPoints(points: ArrayLike<number>): number {
  const count = Math.floor(points.length / 2);
  if (count < 3) {
    return 0;
  }
  const firstX = points[0] ?? 0;
  const firstY = points[1] ?? 0;
  let previousX = firstX;
  let previousY = firstY;
  let sum = 0;
  for (let i = 1; i < count; i += 1) {
    const x = points[i * 2] ?? 0;
    const y = points[i * 2 + 1] ?? 0;
    sum += previousX * y - x * previousY;
    previousX = x;
    previousY = y;
  }
  // Closing edge back to the first point.
  sum += previousX * firstY - firstX * previousY;
  return sum / 2;
}

/**
 * Closed-form signed-area contribution of one cubic segment.
 *
 * With `D_j = P_{j+1} − P_j`, the exact integral is
 * `(1/40)·Σ_j cross(Σ_i c_ij·P_i, D_j)` where the integer rows are
 * `[10, 6, 3, 1]`, `[4, 6, 6, 4]` and `[1, 3, 6, 10]`.
 */
function cubicArea(p0: Point, c1: Point, c2: Point, p3: Point): number {
  const x0 = p0[0];
  const y0 = p0[1];
  const x1 = c1[0];
  const y1 = c1[1];
  const x2 = c2[0];
  const y2 = c2[1];
  const x3 = p3[0];
  const y3 = p3[1];

  const ax0 = 10 * x0 + 6 * x1 + 3 * x2 + x3;
  const ay0 = 10 * y0 + 6 * y1 + 3 * y2 + y3;
  const ax1 = 4 * x0 + 6 * x1 + 6 * x2 + 4 * x3;
  const ay1 = 4 * y0 + 6 * y1 + 6 * y2 + 4 * y3;
  const ax2 = x0 + 3 * x1 + 6 * x2 + 10 * x3;
  const ay2 = y0 + 3 * y1 + 6 * y2 + 10 * y3;

  const dx0 = x1 - x0;
  const dy0 = y1 - y0;
  const dx1 = x2 - x1;
  const dy1 = y2 - y1;
  const dx2 = x3 - x2;
  const dy2 = y3 - y2;

  return (
    CUBIC_AREA_FACTOR *
    (ax0 * dy0 - dx0 * ay0 + (ax1 * dy1 - dx1 * ay1) + (ax2 * dy2 - dx2 * ay2))
  );
}

/**
 * Signed area of a contour: positive = clockwise (SVG y-down).
 *
 * An open contour is closed implicitly by the shoelace sum, which is also what
 * the fill algorithm does. Empty and degenerate contours measure `0`.
 */
export function signedArea(contour: Contour): number {
  let total = 0;
  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let currentY = 0;
  let hasPoint = false;

  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
        startX = segment.to[0];
        startY = segment.to[1];
        currentX = startX;
        currentY = startY;
        hasPoint = true;
        break;
      case "L":
        if (hasPoint) {
          total += 0.5 * (currentX * segment.to[1] - segment.to[0] * currentY);
        }
        currentX = segment.to[0];
        currentY = segment.to[1];
        hasPoint = true;
        break;
      case "C":
        if (hasPoint) {
          total += cubicArea([currentX, currentY], segment.c1, segment.c2, segment.to);
        }
        currentX = segment.to[0];
        currentY = segment.to[1];
        hasPoint = true;
        break;
      case "Z":
        if (hasPoint) {
          total += 0.5 * (currentX * startY - startX * currentY);
        }
        currentX = startX;
        currentY = startY;
        break;
    }
  }

  return total;
}
