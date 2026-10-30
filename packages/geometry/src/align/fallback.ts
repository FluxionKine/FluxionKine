/**
 * Count-mismatch fallback (M2-10).
 *
 * Shapes do not always have the same number of contours (ADR-005 allows a
 * deterministic fallback for "equal or close" counts). A surplus contour is not
 * dropped: it collapses onto the centroid of the nearest matched contour, as a
 * degenerate contour of `N` identical points. Morphing that point-cloud to the
 * real contour fades it in/out instead of popping.
 *
 * The result is closed (a point ring), deterministic (ties break on the
 * target's index) and free of `NaN`.
 */

import { centroid } from "../measure/centroid";
import { DEFAULT_SAMPLES } from "../sample/resample";
import type { Contour, Point, SampledContour } from "../types";

export interface CollapseOptions {
  /** Points to emit per collapsed contour. Default 64. */
  readonly samples?: number;
}

/**
 * Builds a degenerate sampled contour: `samples` copies of `point`.
 *
 * Exported so callers that need the same shape (e.g. a fade target) do not
 * reimplement it.
 */
export function collapseToPoint(point: Point, samples: number = DEFAULT_SAMPLES): SampledContour {
  if (!Number.isInteger(samples) || samples < 1) {
    throw new RangeError(`samples must be a positive integer, received ${samples}`);
  }
  const points = new Float64Array(samples * 2);
  for (let k = 0; k < samples; k += 1) {
    points[k * 2] = point[0];
    points[k * 2 + 1] = point[1];
  }
  return { points, signedArea: 0, arcLength: 0, degenerate: true };
}

/**
 * Collapses every surplus contour onto the nearest matched contour's centroid.
 *
 * @param surplus contours present in one shape but not the other
 * @param matchedTargets the *matched* contours of the other shape (same kind is
 *   the caller's job: pass the outer targets for surplus outer contours)
 * @returns one degenerate sampled contour per surplus contour, in input order
 */
export function collapseSurplus(
  surplus: readonly Contour[],
  matchedTargets: readonly Contour[],
  options?: CollapseOptions,
): SampledContour[] {
  const samples = options?.samples ?? DEFAULT_SAMPLES;
  if (!Number.isInteger(samples) || samples < 1) {
    throw new RangeError(`samples must be a positive integer, received ${samples}`);
  }

  const targetCentroids = matchedTargets.map((contour) => centroid(contour));

  return surplus.map((contour) => {
    const own = centroid(contour);
    if (targetCentroids.length === 0) {
      // Nothing to aim at: fade out where the surplus contour already is.
      return collapseToPoint(own, samples);
    }

    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < targetCentroids.length; index += 1) {
      const target = targetCentroids[index];
      if (target === undefined) {
        continue;
      }
      const distance = Math.hypot(own[0] - target[0], own[1] - target[1]);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }

    return collapseToPoint(targetCentroids[bestIndex] ?? own, samples);
  });
}
