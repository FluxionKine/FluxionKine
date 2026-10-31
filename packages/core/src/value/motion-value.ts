/**
 * `MotionValue` + `motionValue()` (task card M1-02).
 *
 * A value that holds a number, string or object and notifies subscribers
 * synchronously. It knows nothing about time, drivers or rendering.
 *
 * Semantics (ARCHITECTURE.md, ADR-003):
 * - `Object.is` de-dupe, so `NaN` equals `NaN` and `0` differs from `-0`.
 * - Listeners are snapshotted before notifying: subscribing during a
 *   notification waits for the next change, unsubscribing during one is safe.
 * - Re-entrant `set()` is allowed and notifies immediately. There is no
 *   recursion guard (by design: FluxionKine is not a reactivity system).
 * - The unsubscribe function is idempotent.
 */

import type { MotionValue } from "../types";
import { stopActiveDriver } from "../internal/ownership";
import { WRITE, type WritableMotionValue } from "../internal/write";

/**
 * Create a motion value.
 *
 * User `set()` stops the value's active driver (ADR-003). Drivers write through
 * the internal symbol path instead, so they never stop themselves.
 */
export function motionValue<T>(initial: T): MotionValue<T> {
  let current: T = initial;
  /**
   * Copy-on-write listener list: (un)subscribe replaces the array, notify
   * iterates whatever array was current when it started. That gives the
   * snapshot semantics without allocating on every `set()`, the per-frame path.
   */
  let listeners: readonly ((value: T) => void)[] = [];
  /** Velocity reported by the active driver, units per second (v0.2 item 3). */
  let speed = 0;

  function notify(next: T): void {
    const snapshot = listeners;
    for (let index = 0; index < snapshot.length; index += 1) {
      const listener = snapshot[index];
      if (listener === undefined) {
        continue;
      }
      // Skip listeners that were unsubscribed earlier in this same round. A
      // removal always replaces the array, so the identity check is enough.
      if (listeners !== snapshot && !listeners.includes(listener)) {
        continue;
      }
      listener(next);
    }
  }

  function write(next: T): void {
    if (Object.is(next, current)) {
      return;
    }
    current = next;
    notify(next);
  }

  const value: WritableMotionValue<T> = {
    get: (): T => current,
    set: (next: T): void => {
      // User wins, unconditionally (ADR-003 §3): `set()` stops the active driver
      // even when the value is already `Object.is`-equal, otherwise a running
      // spring would keep moving away from what the user just set. The de-dupe
      // below only suppresses the notification. A user write also zeroes the
      // reported velocity: nothing is driving the value any more.
      stopActiveDriver(value);
      speed = 0;
      if (Object.is(next, current)) {
        return;
      }
      write(next);
    },
    subscribe: (listener: (value: T) => void): (() => void) => {
      // Subscribing the same function twice is still one subscription (the
      // previous Set-based semantics).
      if (!listeners.includes(listener)) {
        listeners = [...listeners, listener];
      }
      return (): void => {
        if (listeners.includes(listener)) {
          listeners = listeners.filter((entry) => entry !== listener);
        }
      };
    },
    getVelocity: (): number => speed,
    [WRITE]: (next: T, nextSpeed?: number): void => {
      speed = nextSpeed ?? 0;
      write(next);
    },
  };

  return value;
}
