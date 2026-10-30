/**
 * CSS `cubic-bezier()` solver (ADR-008 §1–2, task card M1-06).
 *
 * The easing is the unit-square cubic Bézier with control points
 * `(0,0)`, `(x1,y1)`, `(x2,y2)`, `(1,1)`:
 *
 *   X(u) = 3(1-u)²u·x1 + 3(1-u)u²·x2 + u³
 *   Y(u) = 3(1-u)²u·y1 + 3(1-u)u²·y2 + u³
 *   ease(x) = Y(u*)  where X(u*) = x
 *
 * `u*` comes from up to 8 Newton iterations with an analytic slope, falling
 * back to at most 20 bisection steps over the monotonic `[0, 1]` interval. That
 * is the ADR-008 algorithm; the numbers match the CSS engine to < 1e-4.
 */

import type { EasingFunction } from "../types";
import { MotionParameterError } from "../internal/errors";

/** Newton iterations before falling back to bisection (ADR-008 §2). */
const NEWTON_ITERATIONS = 8;
/** Bisection steps when Newton is unreliable (ADR-008 §2). */
const BISECTION_ITERATIONS = 20;
/** Accepted residual on `X(u) - x` (ADR-008 §2). */
const RESIDUAL = 1e-6;
/** Slope below which Newton would explode (ADR-008 §2). */
const MIN_SLOPE = 1e-6;

/**
 * Build an easing function from CSS control points.
 *
 * `x1` and `x2` must lie in `[0, 1]` (the CSS grammar); `y1` and `y2` may
 * overshoot. The returned function is defined over `[0, 1]` and clamps outside
 * it — the tween clamps progress in the time domain (ADR-008 §4).
 */
export function createCubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): EasingFunction {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    throw new MotionParameterError(
      `cubic-bezier() control points must be finite; received (${String(x1)}, ${String(y1)}, ${String(x2)}, ${String(y2)})`,
    );
  }
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) {
    throw new MotionParameterError(
      `cubic-bezier() x control points must be within [0, 1]; received x1=${String(x1)}, x2=${String(x2)}`,
    );
  }

  // Polynomial coefficients: X(u) = ((ax·u + bx)·u + cx)·u
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;

  const sampleX = (u: number): number => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number): number => ((ay * u + by) * u + cy) * u;
  const slopeX = (u: number): number => (3 * ax * u + 2 * bx) * u + cx;

  /** Find `u` with `X(u) = x` for `x` in `(0, 1)`. */
  const solveU = (x: number): number => {
    let u = x;
    for (let iteration = 0; iteration < NEWTON_ITERATIONS; iteration += 1) {
      const slope = slopeX(u);
      if (Math.abs(slope) < MIN_SLOPE) {
        break;
      }
      const error = sampleX(u) - x;
      if (Math.abs(error) < RESIDUAL) {
        return u;
      }
      u -= error / slope;
      if (u < 0 || u > 1) {
        // Diverged: hand over to the bracket-based solver.
        break;
      }
    }

    // X(u) is monotonic for x1, x2 in [0, 1], so bisection always converges.
    let low = 0;
    let high = 1;
    let middle = x;
    for (let iteration = 0; iteration < BISECTION_ITERATIONS; iteration += 1) {
      middle = (low + high) / 2;
      const error = sampleX(middle) - x;
      if (Math.abs(error) < RESIDUAL) {
        return middle;
      }
      if (error < 0) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return middle;
  };

  return (t: number): number => {
    if (!Number.isFinite(t)) {
      throw new MotionParameterError(
        `easing() expects a finite progress value; received ${String(t)}`,
      );
    }
    // Exact endpoints, not a floating-point approximation (ADR-008 §3).
    if (t <= 0) {
      return 0;
    }
    if (t >= 1) {
      return 1;
    }
    return sampleY(solveU(t));
  };
}
