/**
 * Path-string emission for `MorphPlan.sample(t)` (M3-02).
 *
 * Every contour is emitted as `M x y L x y … Z` — a polygon through the sampled
 * points, closed implicitly (ADR-009 records the polyline-versus-bezier
 * trade-off). Contours are separated by a single space and the whole string is
 * one line: no newlines, no comments.
 *
 * Interpolation uses the form the task card mandates,
 * `p(t) = p_from·(1 - t) + p_to·t`, because both endpoints are then exact:
 * `t = 0` gives `p_from·1 + p_to·0` and `t = 1` gives `p_from·0 + p_to·1`,
 * whereas `p_from + (p_to - p_from)·t` can drift by one ulp.
 *
 * Values are interpolated and formatted in one pass, so a frame allocates the
 * output string and nothing else.
 */

import { formatNumber } from "./format";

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
}

/**
 * Interpolates every pair at progress `t` and serializes the result.
 *
 * `t` may be any finite number; values outside [0, 1] extrapolate linearly
 * (ADR-002, so an under-damped spring's overshoot still renders).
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
    for (let index = 0; index < count; index += 1) {
      if (index > 0) {
        parts.push("L");
      }
      const x = (from[index * 2] ?? 0) * complement + (to[index * 2] ?? 0) * t;
      const y = (from[index * 2 + 1] ?? 0) * complement + (to[index * 2 + 1] ?? 0) * t;
      parts.push(formatNumber(x, precision));
      parts.push(formatNumber(y, precision));
    }
    parts.push("Z");
    contours.push(parts.join(" "));
  }

  return contours.join(" ");
}
