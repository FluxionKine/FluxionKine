/**
 * SVG primitives as cubic path contours (M2-03).
 *
 * Everything is expressed with lines and cubic Béziers — never arcs — because
 * the morph pipeline interpolates control points (ADR-005). Circles and
 * ellipses use four cubics with the standard magic constant
 * `κ = 0.5522847498` (`4/3 · tan(π/8)`), which keeps the radial error under
 * 0.03 % of the radius.
 *
 * All primitives return a single `Contour`. Compose them into a `Shape` with
 * `shapeFromContours()`.
 */

import type { Contour, Point, Segment } from "./types";

/**
 * Control-point offset that makes one cubic approximate a quarter circle.
 *
 * `4/3 · tan(π/8) = 0.5522847498307936`, truncated to 10 decimals as stated in
 * the M2-03 task card.
 */
export const KAPPA: number = 0.5522847498;

function closedContour(segments: Segment[]): Contour {
  return { segments, closed: true, degenerate: false };
}

function openContour(segments: Segment[]): Contour {
  return { segments, closed: false, degenerate: false };
}

function emptyContour(closed: boolean): Contour {
  return { segments: [], closed, degenerate: true };
}

/** Clamps a primitive length to a finite, non-negative value. */
function sanitizeLength(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

/**
 * Axis-aligned rectangle, optionally with rounded corners.
 *
 * Rounded corners are quarter-ellipse cubics (no arcs); the radii are clamped
 * to half the rectangle so the shape can never self-intersect. The path starts
 * at the top-left corner and runs clockwise, like the SVG element.
 *
 * @param rx corner radius on x; defaults to `0`
 * @param ry corner radius on y; defaults to `rx` (matching SVG)
 */
export function rect(
  x: number,
  y: number,
  width: number,
  height: number,
  rx: number = 0,
  ry: number = rx,
): Contour {
  const w = sanitizeLength(width);
  const h = sanitizeLength(height);
  const radiusX = Math.min(sanitizeLength(rx), w / 2);
  const radiusY = Math.min(sanitizeLength(ry), h / 2);
  const x1 = x + w;
  const y1 = y + h;

  if (radiusX === 0 || radiusY === 0) {
    return closedContour([
      { type: "M", to: [x, y] },
      { type: "L", to: [x1, y] },
      { type: "L", to: [x1, y1] },
      { type: "L", to: [x, y1] },
      { type: "Z" },
    ]);
  }

  const kx = radiusX * KAPPA;
  const ky = radiusY * KAPPA;

  return closedContour([
    { type: "M", to: [x + radiusX, y] },
    { type: "L", to: [x1 - radiusX, y] },
    {
      type: "C",
      c1: [x1 - radiusX + kx, y],
      c2: [x1, y + radiusY - ky],
      to: [x1, y + radiusY],
    },
    { type: "L", to: [x1, y1 - radiusY] },
    {
      type: "C",
      c1: [x1, y1 - radiusY + ky],
      c2: [x1 - radiusX + kx, y1],
      to: [x1 - radiusX, y1],
    },
    { type: "L", to: [x + radiusX, y1] },
    {
      type: "C",
      c1: [x + radiusX - kx, y1],
      c2: [x, y1 - radiusY + ky],
      to: [x, y1 - radiusY],
    },
    { type: "L", to: [x, y + radiusY] },
    {
      type: "C",
      c1: [x, y + radiusY - ky],
      c2: [x + radiusX - kx, y],
      to: [x + radiusX, y],
    },
    { type: "Z" },
  ]);
}

/**
 * Ellipse as four cubics, starting at the top point and running clockwise in
 * SVG's y-down space (so the signed area is positive — the outer-contour
 * convention).
 */
export function ellipse(cx: number, cy: number, rx: number, ry: number): Contour {
  const radiusX = sanitizeLength(rx);
  const radiusY = sanitizeLength(ry);
  const kx = radiusX * KAPPA;
  const ky = radiusY * KAPPA;

  return closedContour([
    { type: "M", to: [cx, cy - radiusY] },
    {
      type: "C",
      c1: [cx + kx, cy - radiusY],
      c2: [cx + radiusX, cy - ky],
      to: [cx + radiusX, cy],
    },
    {
      type: "C",
      c1: [cx + radiusX, cy + ky],
      c2: [cx + kx, cy + radiusY],
      to: [cx, cy + radiusY],
    },
    {
      type: "C",
      c1: [cx - kx, cy + radiusY],
      c2: [cx - radiusX, cy + ky],
      to: [cx - radiusX, cy],
    },
    {
      type: "C",
      c1: [cx - radiusX, cy - ky],
      c2: [cx - kx, cy - radiusY],
      to: [cx, cy - radiusY],
    },
    { type: "Z" },
  ]);
}

/** Circle, clockwise, starting at the top point. */
export function circle(cx: number, cy: number, r: number): Contour {
  return ellipse(cx, cy, r, r);
}

/**
 * Closed polygon through the given points.
 *
 * Two or more points produce one `L` per point after the first; fewer points
 * yield a degenerate (empty) contour rather than an invalid one.
 */
export function polygon(points: readonly Point[]): Contour {
  const head = points[0];
  if (head === undefined || points.length < 2) {
    return emptyContour(true);
  }
  const segments: Segment[] = [{ type: "M", to: head }];
  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    if (point !== undefined) {
      segments.push({ type: "L", to: point });
    }
  }
  segments.push({ type: "Z" });
  return closedContour(segments);
}

/** Open polyline through the given points (no `Z`, `closed: false`). */
export function polyline(points: readonly Point[]): Contour {
  const head = points[0];
  if (head === undefined || points.length < 2) {
    return emptyContour(false);
  }
  const segments: Segment[] = [{ type: "M", to: head }];
  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    if (point !== undefined) {
      segments.push({ type: "L", to: point });
    }
  }
  return openContour(segments);
}

/** Open line segment. */
export function line(x1: number, y1: number, x2: number, y2: number): Contour {
  return openContour([
    { type: "M", to: [x1, y1] },
    { type: "L", to: [x2, y2] },
  ]);
}
