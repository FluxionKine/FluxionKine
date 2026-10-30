/**
 * One-way transform subscription (ARCHITECTURE.md, task card M1-09).
 *
 * `bind` samples the plan immediately, then again on every change of the source
 * progress. It caches nothing and creates no derived `MotionValue` — the engine
 * has no computed values by design.
 */

import type { MotionPlan, MotionValue } from "./types";

/**
 * Call `sink` with `plan.sample(source.get())` now and on every change.
 *
 * @returns an unsubscribe function (idempotent).
 */
export function bind<T>(
  source: MotionValue<number>,
  plan: MotionPlan<T>,
  sink: (value: T) => void,
): () => void {
  sink(plan.sample(source.get()));
  return source.subscribe((progress: number): void => {
    sink(plan.sample(progress));
  });
}
