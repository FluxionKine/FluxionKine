/**
 * Winding, nesting and hole classification (M2-05).
 *
 * Nesting depth is measured with a representative point per contour: a point
 * just *inside* the contour's own boundary (a boundary offset, not the
 * centroid). That distinction matters — the centroid of a donut's outer circle
 * sits inside the hole, while a point offset inward from the outer boundary
 * does not, and only the latter reflects the region the contour actually
 * bounds.
 *
 * A contour whose depth is odd bounds a hole under the usual nonzero-fill
 * convention. The winding sign is then cross-checked against the depth; when
 * they disagree the contour is marked `ambiguous` rather than silently
 * trusting one of them.
 */

import { signedArea, signedAreaOfPoints } from "./area";
import { DEFAULT_SAMPLES, resampleContour } from "../sample/resample";
import type { Point, Shape } from "../types";

/** Sampling used for the polygon approximation of each contour. */
export interface NestingOptions {
  /** Points per contour. Default 64; values below 8 are raised to 8. */
  readonly samples?: number;
}

export interface ContourNesting {
  /** Number of other contours that strictly contain this one. */
  readonly depth: number;
  /** `depth` is odd: this contour bounds a hole. */
  readonly isHole: boolean;
  /** The winding sign disagrees with the nesting depth. */
  readonly ambiguous: boolean;
  /** Signed area of the contour; positive = clockwise. */
  readonly signedArea: number;
}

const MIN_SAMPLES: number = 8;

/**
 * Even-odd point-in-polygon test on interleaved `[x0, y0, x1, y1, …]`.
 *
 * Uses the half-open rule (`y > py` on one endpoint only), so a point level
 * with a vertex is counted exactly once.
 */
export function pointInPolygon(px: number, py: number, points: ArrayLike<number>): boolean {
  const count = Math.floor(points.length / 2);
  if (count < 3) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = count - 1; i < count; j = i, i += 1) {
    const xi = points[i * 2] ?? 0;
    const yi = points[i * 2 + 1] ?? 0;
    const xj = points[j * 2] ?? 0;
    const yj = points[j * 2 + 1] ?? 0;
    if ((yi > py) === (yj > py)) {
      continue;
    }
    const xAtPy = xi + ((py - yi) * (xj - xi)) / (yj - yi);
    if (px < xAtPy) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * A point just inside the polygon boundary.
 *
 * Takes the midpoint of the longest edge and offsets it by a tiny amount along
 * the inward normal (the normal follows the winding, so it works for either
 * direction). The offset is validated against the polygon itself and halved
 * until it lands inside, which keeps thin shapes working.
 */
function representativePoint(points: Float64Array): Point | null {
  const count = Math.floor(points.length / 2);
  if (count < 3) {
    return null;
  }
  const area = signedAreaOfPoints(points);
  if (!(area !== 0)) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < count; i += 1) {
    const x = points[i * 2] ?? 0;
    const y = points[i * 2 + 1] ?? 0;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const diagonal = Math.hypot(maxX - minX, maxY - minY);
  if (!(diagonal > 0)) {
    return null;
  }

  const sign = area > 0 ? 1 : -1;
  const lengths = new Float64Array(count);
  const order: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const next = (i + 1) % count;
    lengths[i] = Math.hypot((points[next * 2] ?? 0) - (points[i * 2] ?? 0), (points[next * 2 + 1] ?? 0) - (points[i * 2 + 1] ?? 0));
    order.push(i);
  }
  order.sort((a, b) => (lengths[b] ?? 0) - (lengths[a] ?? 0));

  const attempts = Math.min(order.length, 8);
  for (let k = 0; k < attempts; k += 1) {
    const start = order[k] ?? 0;
    const end = (start + 1) % count;
    const x0 = points[start * 2] ?? 0;
    const y0 = points[start * 2 + 1] ?? 0;
    const x1 = points[end * 2] ?? 0;
    const y1 = points[end * 2 + 1] ?? 0;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy);
    if (!(length > 0)) {
      continue;
    }
    const normalX = (-dy / length) * sign;
    const normalY = (dx / length) * sign;
    const midX = (x0 + x1) / 2;
    const midY = (y0 + y1) / 2;

    let epsilon = diagonal * 1e-4;
    for (let halving = 0; halving < 16; halving += 1) {
      const px = midX + normalX * epsilon;
      const py = midY + normalY * epsilon;
      if (pointInPolygon(px, py, points)) {
        return [px, py];
      }
      epsilon /= 2;
    }
  }
  return null;
}

/**
 * Classifies every contour of a shape as an outer contour or a hole.
 *
 * Results are ordered like `shape.contours`. Classification is based on the
 * fixed-count polygon approximation, so it is deterministic and cheap; it
 * assumes contours do not intersect (a valid compound path).
 */
export function classifyContours(shape: Shape, options?: NestingOptions): ContourNesting[] {
  const samples = Math.max(MIN_SAMPLES, options?.samples ?? DEFAULT_SAMPLES);
  const polygons = shape.contours.map((contour) => resampleContour(contour, { samples }));
  const probes = polygons.map((polygon) => (polygon.degenerate ? null : representativePoint(polygon.points)));

  return shape.contours.map((contour, index) => {
    const probe = probes[index] ?? null;
    let depth = 0;
    if (probe !== null) {
      for (let other = 0; other < polygons.length; other += 1) {
        if (other === index) {
          continue;
        }
        const polygon = polygons[other];
        if (polygon === undefined || polygon.degenerate) {
          continue;
        }
        if (pointInPolygon(probe[0], probe[1], polygon.points)) {
          depth += 1;
        }
      }
    }

    const area = signedArea(contour);
    const holeByDepth = depth % 2 === 1;
    const holeByWinding = area < 0;
    const ambiguous = area === 0 ? holeByDepth : holeByDepth !== holeByWinding;
    return { depth, isHole: holeByDepth, ambiguous, signedArea: area };
  });
}
