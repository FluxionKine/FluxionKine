/**
 * Deterministic scheduler for tests and simulations (ADR-006 §1, task card M1-01).
 *
 * Time moves only when `advance(ms)` is called: no timers, no RAF, no network.
 * Each call executes exactly one frame, so a test controls the delta sequence
 * the engine sees.
 */

import { MotionParameterError } from "../internal/errors";
import { SchedulerBase } from "./base";

export class ManualScheduler extends SchedulerBase {
  /**
   * Advance the clock by `ms` milliseconds and execute one frame.
   *
   * The first frame of a scheduler reports `delta === 0` (ADR-006 §5); later
   * frames report `min(ms, 40)`. `time` always advances by the full `ms`.
   */
  advance(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) {
      throw new MotionParameterError(
        `ManualScheduler.advance(ms) expects a finite, non-negative duration; received ${String(ms)}`,
      );
    }
    this.runFrame(this.time + ms);
  }

  protected override onFrameRequested(): void {
    // Frames are driven by advance(); nothing to request.
  }

  protected override onIdle(): void {
    // Nothing to release.
  }
}
