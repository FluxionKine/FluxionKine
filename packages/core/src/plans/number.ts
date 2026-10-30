/**
 * Number plan (ADR-001, ADR-002, task card M1-08).
 *
 * `sample(t) = from·(1 - t) + to·t`, the form that keeps both endpoints exact:
 * `from + (to - from)·t` cannot guarantee `sample(1) === to` in floating point.
 *
 * Out-of-range progress is extrapolated linearly (ADR-002: under-damped springs
 * legitimately overshoot). Non-finite progress throws in development builds and
 * returns `NaN` in production (see `internal/env.ts`).
 */

import type { MotionPlan } from "../types";
import { MotionParameterError, NonFiniteProgressError } from "../internal/errors";
import { DEV } from "../internal/env";

/**
 * Create a linear plan between two finite numbers.
 *
 * `sample` accepts every finite `t`, including `t < 0` and `t > 1`.
 */
export function createNumberPlan(from: number, to: number): MotionPlan<number> {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new MotionParameterError(
      `createNumberPlan expects finite endpoints; received from=${String(from)}, to=${String(to)}`,
    );
  }

  // Degenerate plan: the mandated formula can drift by one ulp when
  // `from === to` (e.g. 100·0.9 + 100·0.1 === 100.00000000000001), but ADR-002's
  // invariant is that a constant plan returns that constant for any `t`.
  const constant = from === to;

  return {
    sample: (t: number): number => {
      if (!Number.isFinite(t)) {
        if (DEV) {
          throw new NonFiniteProgressError(t);
        }
        return Number.NaN;
      }
      if (constant) {
        return from;
      }
      return from * (1 - t) + to * t;
    },
  };
}
