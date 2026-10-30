/**
 * Start-point and winding alignment (M2-09).
 *
 * Two contours sampled at the same count still differ by a cyclic rotation of
 * their start point and possibly by winding order. Morphing without fixing that
 * twists the shape through itself, so for each matched pair we search the
 * cyclic offsets and pick the one with the smallest sum of squared distances
 * between corresponding points. `from` is the anchor; the aligned copy of `to`
 * is returned.
 *
 * ## Why the winding search is constrained
 *
 * The task card asks for both windings to be enumerated and the closest one
 * kept, *and* for the two contours to share a winding afterwards. On a
 * symmetric shape (a square, a circle) a reversed copy can be just as close as
 * the original, so an unconstrained search may keep the reversed copy and leave
 * the windings disagreeing. The search therefore visits the winding-preserving
 * direction when the two windings already agree, the reversing direction when
 * they disagree, and both only when a winding is undefined (zero area). The
 * result is still the closest of the admissible placements, and the windings
 * always agree afterwards.
 */

import { signedAreaOfPoints } from "../measure/area";
import type { SampledContour } from "../types";

export interface AlignmentResult {
  /** `to`'s points rotated/reversed so that index k corresponds to `from`'s k. */
  readonly points: Float64Array;
  /** Cyclic offset applied to `to`. */
  readonly offset: number;
  /** Whether `to` was reversed. */
  readonly reversed: boolean;
  /** Sum of squared distances between corresponding points afterwards. */
  readonly error: number;
  /** Signed area of `points`, i.e. the aligned winding. */
  readonly signedArea: number;
}

/**
 * Aligns a sampled contour to a reference contour.
 *
 * Both must carry the same point count (the morph pipeline uses one `samples`
 * option for both shapes).
 *
 * @throws {RangeError} when the two contours have different point counts.
 */
export function alignContours(from: SampledContour, to: SampledContour): AlignmentResult {
  const count = from.points.length / 2;
  const toCount = to.points.length / 2;
  if (count !== toCount) {
    throw new RangeError(`cannot align contours with ${count} and ${toCount} points`);
  }

  if (count === 0) {
    return { points: new Float64Array(0), offset: 0, reversed: false, error: 0, signedArea: 0 };
  }

  const fromArea = signedAreaOfPoints(from.points);
  const toArea = signedAreaOfPoints(to.points);
  const windingKnown = fromArea !== 0 && toArea !== 0;
  const windingDiffers = windingKnown && Math.sign(fromArea) !== Math.sign(toArea);

  // Both windings when the winding is undefined, otherwise only the direction
  // that makes the two contours agree.
  const directions: readonly boolean[] = windingKnown ? [windingDiffers] : [false, true];

  let bestError = Number.POSITIVE_INFINITY;
  let bestOffset = 0;
  let bestReversed = false;

  for (const reversed of directions) {
    for (let offset = 0; offset < count; offset += 1) {
      let sum = 0;
      for (let k = 0; k < count; k += 1) {
        const shifted = (k + offset) % count;
        const j = reversed ? (count - shifted) % count : shifted;
        const dx = (from.points[k * 2] ?? 0) - (to.points[j * 2] ?? 0);
        const dy = (from.points[k * 2 + 1] ?? 0) - (to.points[j * 2 + 1] ?? 0);
        sum += dx * dx + dy * dy;
        if (sum >= bestError) {
          break;
        }
      }
      if (sum < bestError) {
        bestError = sum;
        bestOffset = offset;
        bestReversed = reversed;
      }
    }
  }

  const points = new Float64Array(count * 2);
  for (let k = 0; k < count; k += 1) {
    const shifted = (k + bestOffset) % count;
    const j = bestReversed ? (count - shifted) % count : shifted;
    points[k * 2] = to.points[j * 2] ?? 0;
    points[k * 2 + 1] = to.points[j * 2 + 1] ?? 0;
  }

  return {
    points,
    offset: bestOffset,
    reversed: bestReversed,
    error: bestError,
    signedArea: signedAreaOfPoints(points),
  };
}
