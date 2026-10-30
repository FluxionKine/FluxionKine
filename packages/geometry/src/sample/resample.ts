/**
 * Fixed-count, arc-length resampling (M2-06).
 *
 * A contour is flattened into a polyline whose arc-length error is bounded, the
 * polyline is resampled at `N` equally spaced arc lengths, and the result is
 * returned as a `SampledContour` (`Float64Array` interleaved `[x0, y0, …]` plus
 * the signed area of the sampled polygon).
 *
 * ## Error bound
 *
 * For a cubic Bézier `B`, `|B| ≤ |control polygon|` and `|chord| ≤ |B|`, so the
 * polyline under-estimates the true length by at most
 * `Σ (control polygon − chord)` over its pieces. The refinement loop in
 * `internal/pieces.ts` splits the piece with the largest such gap until that sum
 * is at most `ARC_LENGTH_TOLERANCE × length`, i.e. **0.01 % of the perimeter** —
 * ten times tighter than the 0.1 % the task card asks for. `arcLength` is the
 * length of that polyline, so its relative error is bounded by the same 1e-4.
 *
 * Degenerate contours (empty, or of zero length) never produce `NaN`: they emit
 * `samples` copies of a single position and set `degenerate`.
 */

import { cumulativeLengths, FLATTEN_TOLERANCE, flattenContour } from "../internal/pieces";
import { signedAreaOfPoints } from "../measure/area";
import type { Contour, SampledContour, Shape } from "../types";

/** Resampling options. */
export interface ResampleOptions {
  /** Number of points to emit. Default 64; must be a positive integer. */
  readonly samples?: number;
}

/** Points per contour when `options.samples` is omitted. */
export const DEFAULT_SAMPLES: number = 64;

/**
 * Allowed `Σ (control polygon − chord)` relative to the contour length.
 *
 * 1e-4 = 0.01 % of the perimeter; the task card requires < 0.1 %. The measure
 * functions (perimeter, centroid) share the same tolerance.
 */
export const ARC_LENGTH_TOLERANCE: number = FLATTEN_TOLERANCE;

/**
 * Resamples one contour at `options.samples` equally spaced arc lengths.
 *
 * Points run from the contour's start point forwards; the closing edge back to
 * the first point is implicit, so `signedArea` is the area of the closed
 * polygon.
 *
 * @throws {RangeError} when `options.samples` is not a positive integer.
 */
export function resampleContour(contour: Contour, options?: ResampleOptions): SampledContour {
  const count = options?.samples ?? DEFAULT_SAMPLES;
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`samples must be a positive integer, received ${count}`);
  }

  const { pieces, start, length: arcLength } = flattenContour(contour);

  if (!(arcLength > 0)) {
    // Degenerate: repeat one position, never NaN.
    const first = pieces[0];
    const originX = start?.[0] ?? first?.x0 ?? 0;
    const originY = start?.[1] ?? first?.y0 ?? 0;
    const points = new Float64Array(count * 2);
    for (let k = 0; k < count; k += 1) {
      points[k * 2] = originX;
      points[k * 2 + 1] = originY;
    }
    return { points, signedArea: 0, arcLength: 0, degenerate: true };
  }

  const cumulative = cumulativeLengths(pieces);
  const points = new Float64Array(count * 2);
  const step = arcLength / count;
  const lastPiece = pieces.length - 1;
  let pieceIndex = 0;

  for (let k = 0; k < count; k += 1) {
    const target = Math.min(k * step, arcLength);
    while (pieceIndex < lastPiece && (cumulative[pieceIndex + 1] ?? 0) <= target) {
      pieceIndex += 1;
    }
    const piece = pieces[pieceIndex];
    if (piece === undefined) {
      break;
    }
    const segmentStart = cumulative[pieceIndex] ?? 0;
    const t =
      piece.length > 0 ? Math.min(1, Math.max(0, (target - segmentStart) / piece.length)) : 0;
    points[k * 2] = piece.x0 + (piece.x3 - piece.x0) * t;
    points[k * 2 + 1] = piece.y0 + (piece.y3 - piece.y0) * t;
  }

  return {
    points,
    signedArea: signedAreaOfPoints(points),
    arcLength,
    degenerate: false,
  };
}

/** Resamples every contour of a shape, preserving contour order. */
export function resampleShape(shape: Shape, options?: ResampleOptions): SampledContour[] {
  return shape.contours.map((contour) => resampleContour(contour, options));
}
