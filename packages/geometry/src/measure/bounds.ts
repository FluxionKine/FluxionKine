/**
 * Bounding boxes (M2-07).
 *
 * Curve extrema are solved exactly — `B'(t) = 0` is a quadratic per axis — so a
 * box is never an artefact of flattening: a cubic that bulges past its
 * endpoints extends the box to the bulge, not to a chord sample of it.
 *
 * An empty or degenerate contour has no geometry; following the same convention
 * as sampling, its box is the zero box at the origin (`0, 0, 0, 0`) rather than
 * an infinity or a NaN, so boxes can always be summed or compared.
 */

import type { Contour, Point, Shape } from "../types";

export interface BoundingBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

interface MutableBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  hasPoint: boolean;
}

const ZERO_BOX: BoundingBox = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

function includePoint(bounds: MutableBounds, x: number, y: number): void {
  if (!bounds.hasPoint) {
    bounds.minX = x;
    bounds.minY = y;
    bounds.maxX = x;
    bounds.maxY = y;
    bounds.hasPoint = true;
    return;
  }
  if (x < bounds.minX) {
    bounds.minX = x;
  }
  if (x > bounds.maxX) {
    bounds.maxX = x;
  }
  if (y < bounds.minY) {
    bounds.minY = y;
  }
  if (y > bounds.maxY) {
    bounds.maxY = y;
  }
}

function cubicAt(v0: number, v1: number, v2: number, v3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * v0 + 3 * mt * mt * t * v1 + 3 * mt * t * t * v2 + t * t * t * v3;
}

/** Writes the roots of `a·t² + b·t + c` that fall strictly inside (0, 1). */
function rootsInsideUnitInterval(a: number, b: number, c: number, out: number[]): void {
  if (a === 0) {
    if (b !== 0) {
      const t = -c / b;
      if (t > 0 && t < 1) {
        out.push(t);
      }
    }
    return;
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    return;
  }
  const sqrtDiscriminant = Math.sqrt(discriminant);
  // Numerically stable quadratic roots (avoids cancellation in -b ± sqrt).
  const q = -0.5 * (b + (b < 0 ? -sqrtDiscriminant : sqrtDiscriminant));
  const t1 = q / a;
  if (t1 > 0 && t1 < 1) {
    out.push(t1);
  }
  if (q !== 0) {
    const t2 = c / q;
    if (t2 > 0 && t2 < 1) {
      out.push(t2);
    }
  }
}

/**
 * Extends the box with a cubic's endpoints and its interior extrema.
 *
 * `B'(t)/3 = a t² + b t + c` with `a = -v0 + 3v1 - 3v2 + v3`,
 * `b = 2(v0 - 2v1 + v2)` and `c = v1 - v0`.
 */
function includeCubic(bounds: MutableBounds, p0: Point, c1: Point, c2: Point, p3: Point): void {
  includePoint(bounds, p0[0], p0[1]);
  includePoint(bounds, p3[0], p3[1]);

  const roots: number[] = [];
  rootsInsideUnitInterval(
    -p0[0] + 3 * c1[0] - 3 * c2[0] + p3[0],
    2 * (p0[0] - 2 * c1[0] + c2[0]),
    c1[0] - p0[0],
    roots,
  );
  rootsInsideUnitInterval(
    -p0[1] + 3 * c1[1] - 3 * c2[1] + p3[1],
    2 * (p0[1] - 2 * c1[1] + c2[1]),
    c1[1] - p0[1],
    roots,
  );

  for (const t of roots) {
    includePoint(
      bounds,
      cubicAt(p0[0], c1[0], c2[0], p3[0], t),
      cubicAt(p0[1], c1[1], c2[1], p3[1], t),
    );
  }
}

function toBoundingBox(bounds: MutableBounds): BoundingBox {
  if (!bounds.hasPoint) {
    return ZERO_BOX;
  }
  return { minX: bounds.minX, minY: bounds.minY, maxX: bounds.maxX, maxY: bounds.maxY };
}

/**
 * Tight bounding box of a contour.
 *
 * Degenerate and empty contours return the zero box at the origin.
 */
export function boundingBox(contour: Contour): BoundingBox {
  const bounds: MutableBounds = {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
    hasPoint: false,
  };

  let current: Point = [0, 0];
  for (const segment of contour.segments) {
    switch (segment.type) {
      case "M":
      case "L":
        includePoint(bounds, segment.to[0], segment.to[1]);
        current = segment.to;
        break;
      case "C":
        includeCubic(bounds, current, segment.c1, segment.c2, segment.to);
        current = segment.to;
        break;
      case "Z":
        break;
    }
  }

  return toBoundingBox(bounds);
}

/** Union of the contours' boxes; an empty shape returns the zero box. */
export function shapeBoundingBox(shape: Shape): BoundingBox {
  const bounds: MutableBounds = {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
    hasPoint: false,
  };

  for (const contour of shape.contours) {
    if (contour.degenerate || contour.segments.length === 0) {
      // No geometry of its own: contributing its zero box would drag the union
      // towards the origin.
      continue;
    }
    const box = boundingBox(contour);
    includePoint(bounds, box.minX, box.minY);
    includePoint(bounds, box.maxX, box.maxY);
  }

  return toBoundingBox(bounds);
}
