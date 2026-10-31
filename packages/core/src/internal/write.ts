/**
 * Internal write path shared by every driver (ADR-003 §3, task card M1-02/M1-03).
 *
 * A user calling `MotionValue.set()` stops the active driver. A driver writing
 * its own frames must not, so `motionValue()` exposes a second entry point
 * behind this symbol. The symbol is not reachable from the public API, so user
 * code cannot accidentally bypass the ownership rule.
 *
 * Drivers also report their velocity here (units per second) so
 * `MotionValue.getVelocity()` is updated in the same step as the value
 * (v0.2 item 3).
 */

import type { MotionValue } from "../types";
import { MotionParameterError } from "./errors";

/** Key of the driver-only write path. Never exported from `index.ts`. */
export const WRITE: unique symbol = Symbol("fluxionkine.write");

/** The shape actually created by `motionValue()`. */
export interface WritableMotionValue<T> extends MotionValue<T> {
  [WRITE](value: T, velocity?: number): void;
}

/**
 * Reject a value a driver cannot write: `MotionValue` is a structural type, so
 * a hand-rolled object (e.g. a framework adapter) type-checks but lacks the
 * driver-only write path. Called when a driver is created, so the failure is a
 * clear error at the call site instead of a `TypeError` inside a frame.
 */
export function assertDrivable(value: MotionValue<unknown>, driver: string): void {
  if (typeof (value as Partial<WritableMotionValue<unknown>>)[WRITE] !== "function") {
    throw new MotionParameterError(
      `${driver}() can only drive values created by motionValue(); ` +
        "a custom MotionValue implementation has no driver write path. " +
        "Drive a motionValue() and subscribe your own value to it instead.",
    );
  }
}

/**
 * Write `next` on behalf of a driver: updates the value, its reported velocity
 * and notifies subscribers, but does not stop the active driver.
 *
 * `value` must come from `motionValue()`; drivers check this with
 * `assertDrivable` when they are created.
 */
export function writeValue<T>(value: MotionValue<T>, next: T, velocity?: number): void {
  (value as WritableMotionValue<T>)[WRITE](next, velocity);
}
