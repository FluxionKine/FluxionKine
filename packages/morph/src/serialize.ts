/**
 * Path-string emission for `MorphPlan.sample(t)` (M3-02, v0.2 item 5).
 *
 * Two output styles, same interpolated points:
 *
 * - `"polyline"`: `M x y L x y … Z` — a polygon through the sampled points.
 * - `"bezier"`: `M x y C … Z` — a uniform Catmull-Rom spline through the same
 *   points, converted to cubic segments with a fixed tension of 1/2:
 *   `c1 = p1 + (p2 − p0)/6`, `c2 = p2 − (p3 − p1)/6` for the segment `p1 → p2`
 *   (indices wrap, so the seam is tangent-continuous by construction).
 *
 * The Catmull-Rom conversion is purely local and linear in the point count —
 * no fitting solve, no iteration, no randomness — so it is deterministic and
 * stays cheap per frame.
 *
 * Interpolation uses the form the task card mandates,
 * `p(t) = p_from·(1 - t) + p_to·t`, because both endpoints are then exact:
 * `t = 0` gives `p_from·1 + p_to·0` and `t = 1` gives `p_from·0 + p_to·1`,
 * whereas `p_from + (p_to - p_from)·t` can drift by one ulp.
 *
 * Contours are separated by a single space and the whole string is one line.
 */

import { formatNumber } from "./format";
import type { PairRotation } from "./rotation";

/**
 * Serializes one ring (`M … L … Z`) at the given precision.
 *
 * The ring is closed by `Z`, so the last point must not repeat the first.
 */
export function serializePolygon(points: Float64Array, precision: number): string {
  const count = points.length / 2;
  if (count === 0) {
    return "";
  }
  const parts: string[] = ["M"];
  for (let index = 0; index < count; index += 1) {
    if (index > 0) {
      parts.push("L");
    }
    parts.push(formatNumber(points[index * 2] ?? 0, precision));
    parts.push(formatNumber(points[index * 2 + 1] ?? 0, precision));
  }
  parts.push("Z");
  return parts.join(" ");
}

/** One prepared from/to ring pair; both hold `count` interleaved points. */
export interface InterpolatedPair {
  readonly from: Float64Array;
  readonly to: Float64Array;
  /** Present when the pair rotates (ADR-016); see `planner.PreparedPair`. */
  readonly rotation?: PairRotation;
}

/**
 * Reads one rotated sample point into `[x, y]` terms.
 *
 * `p(t) = lerp(centre) + R(theta*t) * lerp(from - fromCentre, residual)`: the
 * centroid moves linearly, the residual is interpolated linearly, and the whole
 * thing is turned by `theta*t`. One sin/cos pair per contour and six multiplies
 * per point - no allocation.
 */
function rotationTerms(rotation: PairRotation, t: number): {
  readonly cos: number;
  readonly sin: number;
  readonly pivotX: number;
  readonly pivotY: number;
} {
  const angle = rotation.theta * t;
  return {
    cos: Math.cos(angle),
    sin: Math.sin(angle),
    pivotX: rotation.fromCentre[0] + (rotation.toCentre[0] - rotation.fromCentre[0]) * t,
    pivotY: rotation.fromCentre[1] + (rotation.toCentre[1] - rotation.fromCentre[1]) * t,
  };
}

/**
 * Interpolates every pair at progress `t` and serializes the result.
 *
 * `t` may be any finite number; values outside [0, 1] extrapolate linearly
 * (ADR-002, so an under-damped spring's overshoot still renders).
 *
 * A pair carrying a `rotation` (ADR-016) is turned instead of interpolated
 * point-wise; the straight-line arithmetic below is untouched, so an unrotated
 * plan emits exactly the bytes it always did.
 */
export function serializeMorph(
  pairs: readonly InterpolatedPair[],
  t: number,
  precision: number,
): string {
  const complement = 1 - t;
  const contours: string[] = [];

  for (const pair of pairs) {
    const count = pair.from.length / 2;
    if (count === 0) {
      continue;
    }
    const parts: string[] = ["M"];
    const from = pair.from;
    const to = pair.to;

    if (pair.rotation === undefined) {
      for (let index = 0; index < count; index += 1) {
        if (index > 0) {
          parts.push("L");
        }
        const x = (from[index * 2] ?? 0) * complement + (to[index * 2] ?? 0) * t;
        const y = (from[index * 2 + 1] ?? 0) * complement + (to[index * 2 + 1] ?? 0) * t;
        parts.push(formatNumber(x, precision));
        parts.push(formatNumber(y, precision));
      }
    } else {
      const rotation = pair.rotation;
      const { cos, sin, pivotX, pivotY } = rotationTerms(rotation, t);
      for (let index = 0; index < count; index += 1) {
        if (index > 0) {
          parts.push("L");
        }
        const rx =
          ((from[index * 2] ?? 0) - rotation.fromCentre[0]) * complement +
          (rotation.residual[index * 2] ?? 0) * t;
        const ry =
          ((from[index * 2 + 1] ?? 0) - rotation.fromCentre[1]) * complement +
          (rotation.residual[index * 2 + 1] ?? 0) * t;
        parts.push(formatNumber(pivotX + rx * cos - ry * sin, precision));
        parts.push(formatNumber(pivotY + rx * sin + ry * cos, precision));
      }
    }

    parts.push("Z");
    contours.push(parts.join(" "));
  }

  return contours.join(" ");
}

/**
 * Serializes the interpolated contour as cubic segments through the same points.
 *
 * The spline is the standard uniform Catmull-Rom (tension 1/2) converted to
 * Bézier form; the conversion is exact, so the curve passes through every
 * sampled point. `scratch` is reused across calls when it is large enough, which
 * keeps the per-frame allocation to the output string.
 */
export function serializeMorphBezier(
  pairs: readonly InterpolatedPair[],
  t: number,
  precision: number,
  scratch?: Float64Array,
): string {
  const complement = 1 - t;
  const contours: string[] = [];

  for (const pair of pairs) {
    const count = pair.from.length / 2;
    if (count === 0) {
      continue;
    }
    if (count < 3) {
      // Too few points for a smooth ring; the polyline form is the honest one.
      contours.push(serializeMorph([pair], t, precision));
      continue;
    }

    const points = scratch !== undefined && scratch.length >= count * 2
      ? scratch
      : new Float64Array(count * 2);
    if (pair.rotation === undefined) {
      for (let index = 0; index < count; index += 1) {
        points[index * 2] = (pair.from[index * 2] ?? 0) * complement + (pair.to[index * 2] ?? 0) * t;
        points[index * 2 + 1] =
          (pair.from[index * 2 + 1] ?? 0) * complement + (pair.to[index * 2 + 1] ?? 0) * t;
      }
    } else {
      const rotation = pair.rotation;
      const { cos, sin, pivotX, pivotY } = rotationTerms(rotation, t);
      for (let index = 0; index < count; index += 1) {
        const rx =
          ((pair.from[index * 2] ?? 0) - rotation.fromCentre[0]) * complement +
          (rotation.residual[index * 2] ?? 0) * t;
        const ry =
          ((pair.from[index * 2 + 1] ?? 0) - rotation.fromCentre[1]) * complement +
          (rotation.residual[index * 2 + 1] ?? 0) * t;
        points[index * 2] = pivotX + rx * cos - ry * sin;
        points[index * 2 + 1] = pivotY + rx * sin + ry * cos;
      }
    }

    const parts: string[] = [
      "M",
      formatNumber(points[0] ?? 0, precision),
      formatNumber(points[1] ?? 0, precision),
    ];

    for (let index = 0; index < count; index += 1) {
      const previous = (index + count - 1) % count;
      const next = (index + 1) % count;
      const after = (index + 2) % count;

      const startX = points[index * 2] ?? 0;
      const startY = points[index * 2 + 1] ?? 0;
      const endX = points[next * 2] ?? 0;
      const endY = points[next * 2 + 1] ?? 0;

      // Catmull-Rom tangents (tension 1/2) expressed as Bézier controls.
      const control1X = startX + ((endX - (points[previous * 2] ?? 0)) / 6);
      const control1Y = startY + ((endY - (points[previous * 2 + 1] ?? 0)) / 6);
      const control2X = endX - (((points[after * 2] ?? 0) - startX) / 6);
      const control2Y = endY - (((points[after * 2 + 1] ?? 0) - startY) / 6);

      parts.push(
        "C",
        formatNumber(control1X, precision),
        formatNumber(control1Y, precision),
        formatNumber(control2X, precision),
        formatNumber(control2Y, precision),
        formatNumber(endX, precision),
        formatNumber(endY, precision),
      );
    }

    parts.push("Z");
    contours.push(parts.join(" "));
  }

  return contours.join(" ");
}
