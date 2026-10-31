/**
 * Tween driver (ADR-008, task card M1-06/M1-07).
 *
 * Duration + easing, executed in the scheduler's `update` phase:
 *
 *   p     = clamp(elapsed / duration, 0, 1)     // time domain: clamped
 *   value = from + (target - from) · ease(p)    // easing clamps its own input
 *
 * At completion it writes the **exact** target (not `from + Δ·ease(1)`), hands
 * ownership back and fires `onComplete` once.
 *
 * Velocity is the numerical derivative of the easing curve required by
 * ADR-008 §5 (central difference, h = 1e-4, samples clamped to [0, 1]),
 * scaled to units per second. Since v0.2 it is measured **every frame** and
 * written with the value, so `MotionValue.getVelocity()` is never stale (the
 * old lazy measurement could be a frame behind). Exact cost: two extra easing
 * evaluations per frame.
 */

import type {
  FrameTask,
  MotionDriver,
  MotionValue,
  NamedEasing,
  Scheduler,
  TweenOptions,
} from "../types";
import { MotionParameterError } from "../internal/errors";
import { attachDriver, detachDriver, type ActiveDriver } from "../internal/ownership";
import { assertDrivable, writeValue } from "../internal/write";
import { resolveEasing } from "../easing/named";
import { getDefaultScheduler } from "../scheduler/default";

/** Default duration in milliseconds (task card M1-06). */
const DEFAULT_DURATION = 300;

/**
 * Default easing. The task card fixes the duration default but leaves the curve
 * open; `ease-out` is the conventional UI default (motion decelerates into the
 * target, matching the near-critical default spring). Override via `options`.
 */
const DEFAULT_EASING: NamedEasing = "ease-out";

/** Progress step of the central difference (ADR-008 §5). */
const VELOCITY_STEP = 1e-4;

function clampProgress(value: number): number {
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}

/**
 * Drive `value` towards `target` over `duration` milliseconds.
 *
 * The driver starts immediately and takes ownership of the value (ADR-003).
 * Unlike the spring it does not use the predecessor's velocity: its trajectory
 * is fully described by `(from, target, duration, easing)`.
 */
export function tween(
  value: MotionValue<number>,
  target: number,
  options?: TweenOptions,
): MotionDriver {
  assertDrivable(value, "tween");
  if (!Number.isFinite(target)) {
    throw new MotionParameterError(
      `tween target must be a finite number; received ${String(target)}`,
    );
  }
  const duration = options?.duration ?? DEFAULT_DURATION;
  if (!Number.isFinite(duration) || duration < 0) {
    throw new MotionParameterError(
      `tween duration must be a finite number of milliseconds >= 0; received ${String(duration)}`,
    );
  }
  const easing = resolveEasing(options?.easing ?? DEFAULT_EASING);
  const scheduler: Scheduler = options?.scheduler ?? getDefaultScheduler();
  const onComplete = options?.onComplete;

  let running = false;
  let completed = false;
  let from = value.get();
  /** Milliseconds of clamped frame time since the current run started. */
  let elapsed = 0;
  let progress = 0;
  /** Last measured velocity, retained after the driver stops (M1-07). */
  let retainedVelocity = 0;

  function measureVelocity(): number {
    // A zero-duration tween completes inside `start()`; it never has a speed.
    if (duration === 0) {
      return 0;
    }
    const low = clampProgress(progress - VELOCITY_STEP);
    const high = clampProgress(progress + VELOCITY_STEP);
    const slope = (easing(high) - easing(low)) / (2 * VELOCITY_STEP);
    if (!Number.isFinite(slope)) {
      throw new MotionParameterError(
        "tween easing returned a non-finite value; velocity is undefined",
      );
    }
    const measured = (slope * (target - from)) / (duration / 1000);
    retainedVelocity = measured;
    return measured;
  }

  const handle: ActiveDriver = {
    stop: (): void => {
      stop();
    },
    velocity: (): number => retainedVelocity,
  };

  function stop(): void {
    running = false;
    scheduler.cancel(task);
    detachDriver(value, handle);
  }

  function complete(): void {
    running = false;
    detachDriver(value, handle);
    if (!completed) {
      completed = true;
      onComplete?.();
    }
  }

  const task: FrameTask = (frame): boolean => {
    if (!running) {
      return false;
    }
    try {
      if (frame.delta > 0) {
        elapsed += frame.delta;
      }
      const nextProgress = duration === 0 ? 1 : clampProgress(elapsed / duration);
      progress = nextProgress;

      if (nextProgress >= 1) {
        // Keep the measured velocity for a potential successor (ADR-003 §4) ...
        measureVelocity();
        // ... but the value itself has stopped moving, so a reader of
        // `getVelocity()` must not see the endpoint slope of the curve.
        writeValue(value, target, 0);
        complete();
        return false;
      }

      const eased = easing(nextProgress);
      if (!Number.isFinite(eased)) {
        throw new MotionParameterError(
          `tween easing returned a non-finite value at progress ${String(nextProgress)}`,
        );
      }
      // Measured every frame so `getVelocity()` tracks the live curve.
      const speed = measureVelocity();
      writeValue(value, from + (target - from) * eased, speed);
      return true;
    } catch (error) {
      // A broken custom easing must not leave a zombie driver attached.
      stop();
      throw error;
    }
  };

  function start(): void {
    if (running) {
      return;
    }
    from = value.get();
    attachDriver(value, handle);
    elapsed = 0;
    progress = 0;
    retainedVelocity = 0;
    completed = false;
    running = true;

    if (duration === 0) {
      // ADR-008 §4: complete synchronously, do not queue a frame.
      writeValue(value, target, 0);
      complete();
      return;
    }

    try {
      scheduler.schedule(task, "update");
    } catch (error) {
      running = false;
      detachDriver(value, handle);
      throw error;
    }
  }

  const driver: MotionDriver & ActiveDriver = {
    start,
    stop,
    isRunning: (): boolean => running,
    // Updated every frame by the task, so this is never stale.
    velocity: (): number => retainedVelocity,
  };

  driver.start();
  return driver;
}
