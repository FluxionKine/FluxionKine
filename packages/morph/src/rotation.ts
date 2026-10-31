/**
 * Optional rotation interpolation (ADR-016).
 *
 * Point-wise linear interpolation is a translation for every point: a pair of
 * contours that differ by a turn morphs by sliding each point along a chord,
 * which flattens the shape through the middle of the animation. With
 * `rotation: "auto"` a matched pair instead gets a rigid decomposition -
 *
 *     frame(t) = lerp(centre) + R(theta * t) * lerp(from - fromCentre, residual)
 *
 * - so the contour turns about its moving centroid and only what cannot be
 * rotated (a length change, a local deformation) is interpolated linearly.
 * `residual` is `R(-theta) * (to - toCentre)`, which makes both endpoints exact
 * and keeps the per-frame cost to one sin/cos pair plus four multiplies per
 * point.
 *
 * ## Why the alignment is re-searched
 *
 * `alignContours` picks the cyclic offset that minimises the *translation*
 * error. That is the right answer for a straight-line morph and the wrong one
 * for a rotation: on `plus -> close` it returns 38.4 degrees with a 1.71-unit
 * RMS residual, while the placement that minimises the residual *after* the
 * rotation gives 44.7 degrees at 0.30. So this module searches the same
 * admissible placements itself (winding agreement plus every cyclic offset)
 * and keeps the one whose rigid residual is smallest.
 *
 * ## Threshold
 *
 * Pairs below `ROTATION_THRESHOLD` (20 degrees) return `undefined`, so the
 * planner plans them exactly as without the option: the measured mid-frame
 * difference from the rigid result is 0.9 % at 15 degrees and 3.3 % at 20, so
 * there is nothing to gain there and the straight-line path is both cheaper and
 * byte-for-byte the old output.
 *
 * ## Ties and the half turn
 *
 * Two placements can be equally good, and the choice changes the animation:
 * a capsule turned by 15 degrees fits under a 15-degree rotation and, because
 * the capsule is symmetric under a half turn about its own centre, under a
 * 195-degree one as well. The rule is measured, not arbitrary:
 *
 * - placements within `max(1e-6, 1e-3 * best)` RMS count as tied (the absolute
 *   floor absorbs resampling noise, measured at 6e-8 for a rotated capsule);
 * - of the tied placements the smallest |theta| wins - the shortest motion.
 *   This keeps a pair of identical or congruent contours from spinning when a
 *   slide explains it exactly (measured: the lock body fits at 0 degrees with
 *   zero residual, its half-turn twin at 3e-5);
 * - then the smaller offset, then the non-reversed placement, so the result is
 *   a total order independent of iteration order.
 *
 * A genuine half turn (an asymmetric shape flipped 180 degrees) has only one
 * exact placement, and its angle is snapped to `+PI` within `HALF_TURN_EPSILON`
 * (0.01 rad): at exactly a half turn both directions are the same rotation and
 * only the intermediate frames differ, and the raw `atan2` sign there is
 * rounding noise. `+PI` means clockwise on screen, always.
 */

import { signedAreaOfPoints } from "@fluxionkine/geometry";
import type { Point } from "@fluxionkine/geometry";

/** Turn at or above which a matched pair is rotated, in radians (20 degrees). */
export const ROTATION_THRESHOLD: number = 0.3490658503988659;

/** Angles within this of a half turn are canonicalised to `+PI` (radians). */
const HALF_TURN_EPSILON: number = 1e-2;

/** Spread below which a ring counts as a single point (squared units). */
const SPREAD_EPSILON: number = 1e-18;

/** Tie tolerance relative to the best residual. */
const TIE_RELATIVE: number = 1e-3;

/** Absolute floor of the tie tolerance, in user units (RMS). */
const TIE_ABSOLUTE: number = 1e-6;

/** The rigid motion of one matched pair. */
export interface PairRotation {
  /** Signed angle in radians; positive turns clockwise on screen. */
  readonly theta: number;
  /** Mean of the `from` ring: where the rotation starts. */
  readonly fromCentre: Point;
  /** Mean of the `to` ring: where it ends. */
  readonly toCentre: Point;
  /** `R(-theta) * (to - toCentre)`, interleaved; interpolate it linearly. */
  readonly residual: Float64Array;
}

/** A rigid alignment: the `to` ring re-indexed for the fit, plus its motion. */
export interface RotatedPair {
  /** `to`'s points permuted/reversed so that index k corresponds to `from`'s k. */
  readonly points: Float64Array;
  readonly rotation: PairRotation;
}

function meanPoint(points: Float64Array): Point {
  const count = points.length / 2;
  let sumX = 0;
  let sumY = 0;
  for (let index = 0; index < count; index += 1) {
    sumX += points[index * 2] ?? 0;
    sumY += points[index * 2 + 1] ?? 0;
  }
  return [sumX / count, sumY / count];
}

function spreadOf(points: Float64Array, centre: Point): number {
  const count = points.length / 2;
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const dx = (points[index * 2] ?? 0) - centre[0];
    const dy = (points[index * 2 + 1] ?? 0) - centre[1];
    sum += dx * dx + dy * dy;
  }
  return sum;
}

/** Snaps a half turn to `+PI` so the direction is never rounding noise. */
function canonicalAngle(theta: number): number {
  return Math.abs(theta) >= Math.PI - HALF_TURN_EPSILON ? Math.PI : theta;
}

/** `R(-theta)` applied to `to - toCentre`, interleaved. */
function residualOf(to: Float64Array, toCentre: Point, theta: number): Float64Array {
  const count = to.length / 2;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const residual = new Float64Array(count * 2);
  for (let index = 0; index < count; index += 1) {
    const dx = (to[index * 2] ?? 0) - toCentre[0];
    const dy = (to[index * 2 + 1] ?? 0) - toCentre[1];
    residual[index * 2] = dx * cos + dy * sin;
    residual[index * 2 + 1] = -dx * sin + dy * cos;
  }
  return residual;
}

/** `true` when candidate `a` wins the tie rule against `b`. */
function prefers(a: number, aTheta: number, b: number, bTheta: number, count: number): boolean {
  const magnitude = Math.abs(aTheta);
  const other = Math.abs(bTheta);
  if (magnitude !== other) {
    return magnitude < other;
  }
  const aOffset = a % count;
  const bOffset = b % count;
  if (aOffset !== bOffset) {
    return aOffset < bOffset;
  }
  return a < count && b >= count;
}

/**
 * Fits the rigid rotation of one matched pair.
 *
 * Returns `undefined` when the pair should keep the straight-line path: no
 * spread on one side (a collapsed ring has no axis), or a best fit below
 * `ROTATION_THRESHOLD`. The planner then calls `alignContours` as before, so an
 * unrotated pair is planned and rendered exactly as it was before ADR-016.
 */
export function fitRotatedPair(from: Float64Array, to: Float64Array): RotatedPair | undefined {
  const count = from.length / 2;
  if (count === 0) {
    return undefined;
  }
  const fromCentre = meanPoint(from);
  const toCentre = meanPoint(to);
  const spreadFrom = spreadOf(from, fromCentre);
  const spreadTo = spreadOf(to, toCentre);
  if (spreadFrom <= SPREAD_EPSILON || spreadTo <= SPREAD_EPSILON) {
    return undefined;
  }

  // Same winding rule as `alignContours`: keep the direction that makes the two
  // windings agree, and search both only when a winding is undefined.
  const fromArea = signedAreaOfPoints(from);
  const toArea = signedAreaOfPoints(to);
  const windingKnown = fromArea !== 0 && toArea !== 0;
  const secondDirection = windingKnown && Math.sign(fromArea) !== Math.sign(toArea);
  const directionCount = windingKnown ? 1 : 2;
  const reversedFor = (direction: number): boolean =>
    directionCount === 1 ? secondDirection : direction === 1;

  const size = directionCount * count;
  const thetas = new Float64Array(size);
  const errors = new Float64Array(size);

  for (let direction = 0; direction < directionCount; direction += 1) {
    const reversed = reversedFor(direction);
    for (let offset = 0; offset < count; offset += 1) {
      let cross = 0;
      let dot = 0;
      let spreadB = 0;
      for (let index = 0; index < count; index += 1) {
        const shifted = (index + offset) % count;
        const target = reversed ? (count - shifted) % count : shifted;
        const ax = (from[index * 2] ?? 0) - fromCentre[0];
        const ay = (from[index * 2 + 1] ?? 0) - fromCentre[1];
        const bx = (to[target * 2] ?? 0) - toCentre[0];
        const by = (to[target * 2 + 1] ?? 0) - toCentre[1];
        cross += ax * by - ay * bx;
        dot += ax * bx + ay * by;
        spreadB += bx * bx + by * by;
      }
      const slot = direction * count + offset;
      thetas[slot] = canonicalAngle(Math.atan2(cross, dot));
      // Summed |R(theta)a - b|^2 = sum|a|^2 + sum|b|^2 - 2(cos*dot + sin*cross),
      // and at the optimal theta the bracket is hypot(dot, cross).
      errors[slot] = Math.sqrt(
        Math.max(0, spreadFrom + spreadB - 2 * Math.hypot(dot, cross)) / count,
      );
    }
  }

  let best = 0;
  for (let slot = 1; slot < size; slot += 1) {
    if ((errors[slot] ?? 0) < (errors[best] ?? 0)) {
      best = slot;
    }
  }
  const tolerance = Math.max(TIE_ABSOLUTE, TIE_RELATIVE * (errors[best] ?? 0));
  let chosen = best;
  for (let slot = 0; slot < size; slot += 1) {
    if ((errors[slot] ?? 0) > (errors[best] ?? 0) + tolerance) {
      continue;
    }
    if (prefers(slot, thetas[slot] ?? 0, chosen, thetas[chosen] ?? 0, count)) {
      chosen = slot;
    }
  }

  const theta = thetas[chosen] ?? 0;
  if (Math.abs(theta) < ROTATION_THRESHOLD) {
    return undefined;
  }

  const offset = chosen % count;
  const reversed = reversedFor(Math.floor(chosen / count));
  const points = new Float64Array(count * 2);
  for (let index = 0; index < count; index += 1) {
    const shifted = (index + offset) % count;
    const target = reversed ? (count - shifted) % count : shifted;
    points[index * 2] = to[target * 2] ?? 0;
    points[index * 2 + 1] = to[target * 2 + 1] ?? 0;
  }

  return {
    points,
    rotation: { theta, fromCentre, toCentre, residual: residualOf(points, toCentre, theta) },
  };
}
