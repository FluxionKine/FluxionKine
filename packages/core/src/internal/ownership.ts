/**
 * Driver ownership registry (ADR-003, task card M1-03).
 *
 * One active driver per `MotionValue`:
 *
 * - `attachDriver` stops the previous driver and returns its velocity so the
 *   new driver can start without a visible kink.
 * - `detachDriver` is what a driver calls when it settles.
 * - `stopActiveDriver` is what a *user* `set()` calls: user wins.
 * - Driver writes go through `WRITE` (`internal/write.ts`) and never reach
 *   `stopActiveDriver`, so a driver cannot stop itself by writing.
 *
 * Not exported from `index.ts`. Velocity is not public API in v0.1.
 */

import type { MotionValue } from "../types";

/** The subset of a driver the registry needs. Never part of the public API. */
export interface ActiveDriver {
  /** Stop writing and release ownership. Keeps the value where it is. */
  stop(): void;
  /** Instantaneous velocity in units per second, clamped-free (M1-07). */
  velocity(): number;
}

const registry = new WeakMap<object, ActiveDriver>();

/**
 * Make `driver` the value's only active driver.
 *
 * Stops and removes the previous driver first, then returns the velocity it
 * reported at hand-off time, or `null` when there was no previous driver.
 */
export function attachDriver(value: MotionValue<number>, driver: ActiveDriver): number | null {
  const previous = registry.get(value);
  if (previous === driver) {
    // Defensive: attaching the same driver twice must not stop it.
    return previous.velocity();
  }
  if (previous === undefined) {
    registry.set(value, driver);
    return null;
  }
  // Read before stopping: a stopped driver no longer measures its motion.
  const inherited = previous.velocity();
  previous.stop();
  // `stop()` normally detaches itself; delete defensively so a driver that
  // ignores the registry cannot survive as a ghost owner.
  registry.delete(value);
  registry.set(value, driver);
  return inherited;
}

/**
 * Release ownership. Pass `driver` to avoid detaching a successor that has
 * already taken over (e.g. when `stop()` runs during `attachDriver`).
 */
export function detachDriver(value: MotionValue<number>, driver?: ActiveDriver): void {
  if (driver === undefined) {
    registry.delete(value);
    return;
  }
  if (registry.get(value) === driver) {
    registry.delete(value);
  }
}

/** User-initiated write: stop the active driver, if any (ADR-003 §3). */
export function stopActiveDriver(value: object): void {
  const active = registry.get(value);
  if (active === undefined) {
    return;
  }
  // Delete first: a driver's `stop()` detaches itself, and re-entering the
  // registry from inside its own stop would otherwise loop.
  registry.delete(value);
  active.stop();
}

/** Is a driver currently driving this value? */
export function isDriven(value: object): boolean {
  return registry.has(value);
}
