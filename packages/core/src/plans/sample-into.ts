/**
 * Allocation-free plan sampling (v0.2 item 1).
 *
 * `MotionPlan.sampleInto` is optional: plans whose output is a mutable record
 * implement it so per-frame loops can reuse one output object. This helper lets
 * callers write that loop once:
 *
 * ```ts
 * const out = { x: 0, y: 0, rotate: 0, scale: 0 };
 * scheduler.schedule(() => {
 *   sampleInto(plan, value.get(), out); // no allocation when the plan supports it
 * });
 * ```
 */

import type { MotionPlan } from "../types";

/**
 * Sample `plan` into `out`.
 *
 * Returns `out` (identity preserved) when the plan implements `sampleInto`.
 * Plans without it fall back to `plan.sample(t)`, which allocates a fresh value
 * — that value is returned and `out` is left untouched.
 */
export function sampleInto<T>(plan: MotionPlan<T>, t: number, out: T): T {
  return plan.sampleInto === undefined ? plan.sample(t) : plan.sampleInto(t, out);
}
