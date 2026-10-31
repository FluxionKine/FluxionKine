/**
 * Spring driver (ADR-003, ADR-007, task card M1-05).
 *
 * `spring(value, target)` registers one `update` task, accumulates the
 * scheduler's clamped `frame.delta` and writes the analytic solution through the
 * driver-only write path. At rest it snaps to the exact target, hands ownership
 * back and fires `onComplete` once.
 *
 * `stop()` keeps the current position; `start()` re-solves from the current
 * value **and** the current velocity, so a pause/resume or a retarget does not
 * kink. The driver exposes an internal `velocity()` that is not part of the
 * public `MotionDriver` type (ADR-003 §4, M1-07).
 */

import type { FrameTask, MotionDriver, MotionValue, Scheduler, SpringOptions } from "../types";
import { MotionParameterError } from "../internal/errors";
import { attachDriver, detachDriver, type ActiveDriver } from "../internal/ownership";
import { assertDrivable, writeValue } from "../internal/write";
import { getDefaultScheduler } from "../scheduler/default";
import {
  DEFAULT_SPRING_CONFIG,
  isSpringAtRest,
  solveSpring,
  validateSpringConfig,
  type SpringConfig,
} from "./spring-solver";

function resolveConfig(options: SpringOptions | undefined): SpringConfig {
  const config: SpringConfig = {
    stiffness: options?.stiffness ?? DEFAULT_SPRING_CONFIG.stiffness,
    damping: options?.damping ?? DEFAULT_SPRING_CONFIG.damping,
    mass: options?.mass ?? DEFAULT_SPRING_CONFIG.mass,
    restSpeed: options?.restSpeed ?? DEFAULT_SPRING_CONFIG.restSpeed,
    restDelta: options?.restDelta ?? DEFAULT_SPRING_CONFIG.restDelta,
  };
  validateSpringConfig(config);
  return config;
}

/**
 * Drive `value` towards `target` with a spring.
 *
 * The driver starts immediately and is the value's only active driver
 * (ADR-003): an earlier driver is stopped and its velocity is inherited.
 */
export function spring(
  value: MotionValue<number>,
  target: number,
  options?: SpringOptions,
): MotionDriver {
  assertDrivable(value, "spring");
  if (!Number.isFinite(target)) {
    throw new MotionParameterError(
      `spring target must be a finite number; received ${String(target)}`,
    );
  }

  const scheduler: Scheduler = options?.scheduler ?? getDefaultScheduler();
  const config = resolveConfig(options);
  const onComplete = options?.onComplete;

  let running = false;
  let completed = false;
  let from = value.get();
  let initialVelocity = 0;
  /** Seconds of clamped frame time since the current run started. */
  let elapsed = 0;
  /** Last computed velocity, retained after the driver stops (M1-07). */
  let velocity = 0;

  const handle: ActiveDriver = {
    stop: (): void => {
      stop();
    },
    velocity: (): number => velocity,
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
    if (frame.delta > 0) {
      elapsed += frame.delta / 1000;
    }
    const state = solveSpring(config, from, initialVelocity, target, elapsed);
    velocity = state.v;
    if (isSpringAtRest(state.x, state.v, target, config)) {
      // Exact target, so a downstream plan sees an exact endpoint (ADR-002).
      writeValue(value, target, velocity);
      complete();
      return false;
    }
    // The analytic velocity travels with the value for `getVelocity()`.
    writeValue(value, state.x, velocity);
    return true;
  };

  function start(): void {
    if (running) {
      return;
    }
    from = value.get();
    const inherited = attachDriver(value, handle);
    initialVelocity = inherited === null ? velocity : inherited;
    velocity = initialVelocity;
    elapsed = 0;
    completed = false;
    running = true;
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
    velocity: (): number => velocity,
  };

  driver.start();
  return driver;
}
