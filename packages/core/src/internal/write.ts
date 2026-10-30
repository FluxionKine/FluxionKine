/**
 * Internal write path shared by every driver (ADR-003 §3, task card M1-02/M1-03).
 *
 * A user calling `MotionValue.set()` stops the active driver. A driver writing
 * its own frames must not, so `motionValue()` exposes a second entry point
 * behind this symbol. The symbol is not reachable from the public API, so user
 * code cannot accidentally bypass the ownership rule.
 */

import type { MotionValue } from "../types";

/** Key of the driver-only write path. Never exported from `index.ts`. */
export const WRITE: unique symbol = Symbol("fluxionkine.write");

/** The shape actually created by `motionValue()`. */
export interface WritableMotionValue<T> extends MotionValue<T> {
  [WRITE](value: T): void;
}

/**
 * Write `next` on behalf of a driver: updates the value and notifies
 * subscribers, but does not stop the active driver.
 *
 * `value` must come from `motionValue()`; drivers are only ever handed core
 * motion values.
 */
export function writeValue<T>(value: MotionValue<T>, next: T): void {
  (value as WritableMotionValue<T>)[WRITE](next);
}
