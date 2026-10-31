/**
 * Curvature-aware adaptive sampling (v0.2 open question 2).
 *
 * Answers "how many points does this contour actually need?" from the same
 * error-bounded polyline the sampler uses, so the answer costs one flattening
 * and no fitting:
 *
 * 1. flatten the contour (perimeter `L`, vertex ring);
 * 2. take the **smallest radius of curvature** over the ring — the osculating
 *    circle through each vertex and its two neighbours, `R = a·b·c / (2·|a×b|)`;
 * 3. invert the sagitta relation `s = c² / (8R)` for the chord length
 *    `c = sqrt(8·s·R)` allowed by the tolerance;
 * 4. `N = clamp(ceil(L / c), minSamples, maxSamples)`.
 *
 * A straight edge has no curvature (`R = ∞`), so polygons are bounded by their
 * corners; a circle of radius `R` yields `L / sqrt(8·s·R)` points. The count is a
 * pure function of the geometry and the options — deterministic, no iteration,
 * no randomness.
 *
 * Degenerate contours (no drawable segment, zero length, fewer than three
 * vertices) have no curvature to measure and return `minSamples`.
 */

import { flattenContour } from "../internal/pieces";
import type { Piece } from "../internal/pieces";
import type { Contour } from "../types";

export interface AdaptiveSamplingOptions {
  /** Allowed chord sagitta, in user units. Default 0.05. Must be > 0. */
  readonly tolerance?: number;
  /** Lower bound on the result. Default 16. */
  readonly minSamples?: number;
  /** Upper bound on the result. Default 512. */
  readonly maxSamples?: number;
}

/** Default sagitta budget, in user units (an icon viewBox is typically 24–48). */
export const DEFAULT_ADAPTIVE_TOLERANCE: number = 0.05;

/** Default lower bound: enough points to keep a small contour recognisable. */
export const DEFAULT_ADAPTIVE_MIN_SAMPLES: number = 16;

/** Default upper bound: keeps planning and per-frame cost bounded. */
export const DEFAULT_ADAPTIVE_MAX_SAMPLES: number = 512;

/**
 * Smallest osculating radius over the polyline's vertex ring.
 *
 * Returns `Infinity` when no vertex turns (a straight line) so the caller falls
 * back to `minSamples`.
 */
function smallestRadius(pieces: readonly Piece[]): number {
  const count = pieces.length;
  let smallest = Number.POSITIVE_INFINITY;
  for (let index = 0; index < count; index += 1) {
    const previous = pieces[(index + count - 1) % count];
    const current = pieces[index];
    const next = pieces[(index + 1) % count];
    if (previous === undefined || current === undefined || next === undefined) {
      continue;
    }
    // Edges around the vertex and the chord that closes the triangle.
    const ax = current.x0 - previous.x0;
    const ay = current.y0 - previous.y0;
    const bx = next.x0 - current.x0;
    const by = next.y0 - current.y0;
    const sideA = Math.hypot(ax, ay);
    const sideB = Math.hypot(bx, by);
    if (!(sideA > 0) || !(sideB > 0)) {
      continue;
    }
    // Circumradius of (previous, current, next): a·b·c / (4·area) with
    // area = |a × b| / 2, so the factor is 2·|a × b|.
    const cross = Math.abs(ax * by - ay * bx);
    if (!(cross > 0)) {
      continue;
    }
    const sideC = Math.hypot(next.x0 - previous.x0, next.y0 - previous.y0);
    const radius = (sideA * sideB * sideC) / (2 * cross);
    if (Number.isFinite(radius) && radius > 0 && radius < smallest) {
      smallest = radius;
    }
  }
  return smallest;
}

/**
 * Number of points a curvature-aware sampler would use for this contour.
 *
 * @throws {RangeError} when `tolerance` is not a positive finite number, or
 *   `minSamples` / `maxSamples` are not integers with `1 ≤ min ≤ max`.
 */
export function adaptiveSampleCount(contour: Contour, options?: AdaptiveSamplingOptions): number {
  const tolerance = options?.tolerance ?? DEFAULT_ADAPTIVE_TOLERANCE;
  const minSamples = options?.minSamples ?? DEFAULT_ADAPTIVE_MIN_SAMPLES;
  const maxSamples = options?.maxSamples ?? DEFAULT_ADAPTIVE_MAX_SAMPLES;

  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError(`tolerance must be a positive finite number, received ${tolerance}`);
  }
  if (!Number.isInteger(minSamples) || minSamples < 1) {
    throw new RangeError(`minSamples must be a positive integer, received ${minSamples}`);
  }
  if (!Number.isInteger(maxSamples) || maxSamples < minSamples) {
    throw new RangeError(
      `maxSamples must be an integer >= minSamples (${minSamples}), received ${maxSamples}`,
    );
  }

  const flattened = flattenContour(contour);
  if (flattened.pieces.length < 3 || !(flattened.length > 0)) {
    return minSamples;
  }

  const radius = smallestRadius(flattened.pieces);
  if (!Number.isFinite(radius)) {
    return minSamples;
  }

  const spacing = Math.sqrt(8 * tolerance * radius);
  if (!(spacing > 0)) {
    return maxSamples;
  }

  const needed = Math.ceil(flattened.length / spacing);
  if (!Number.isFinite(needed)) {
    return maxSamples;
  }
  return Math.min(maxSamples, Math.max(minSamples, needed));
}
