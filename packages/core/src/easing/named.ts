/**
 * Named easings = the CSS keyword table (ADR-008 §3, task card M1-06).
 *
 * Every keyword resolves to the same cubic-Bézier machinery, so a design file's
 * `cubic-bezier()` can be ported without a conversion table.
 */

import type { EasingFunction, NamedEasing } from "../types";
import { MotionParameterError } from "../internal/errors";
import { createCubicBezier } from "./cubic-bezier";

/** `(x1, y1, x2, y2)` of a CSS `cubic-bezier()`. */
export type CubicBezierPoints = readonly [number, number, number, number];

/** CSS keyword → control points (ADR-008 §3). */
export const NAMED_EASING_POINTS: Readonly<Record<NamedEasing, CubicBezierPoints>> = Object.freeze({
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
});

/** Resolve a CSS keyword or a user easing function to an easing function. */
export function resolveEasing(easing: NamedEasing | EasingFunction): EasingFunction {
  if (typeof easing === "function") {
    return easing;
  }
  const points: CubicBezierPoints | undefined = NAMED_EASING_POINTS[easing];
  if (points === undefined) {
    throw new MotionParameterError(`Unknown easing "${String(easing)}"`);
  }
  return createCubicBezier(points[0], points[1], points[2], points[3]);
}
