import { describe, expect, it } from "vitest";

import type { MotionDriver } from "../src/types";
import { AnimationFrameUnavailableError, MotionParameterError } from "../src/internal/errors";
import { isDriven, type ActiveDriver } from "../src/internal/ownership";
import { spring } from "../src/drivers/spring";
import { solveSpring, type SpringPhysics } from "../src/drivers/spring-solver";
import { ManualScheduler } from "../src/scheduler/manual";
import { motionValue } from "../src/value/motion-value";
import { advanceFrames } from "./helpers";

const UNDERDAMPED: SpringPhysics = { stiffness: 100, damping: 10, mass: 1 };
const OVERDAMPED: SpringPhysics = { stiffness: 100, damping: 80, mass: 1 };

/** Internal velocity, not part of the public `MotionDriver` type (M1-07). */
function readVelocity(driver: MotionDriver): number {
  return (driver as unknown as ActiveDriver).velocity();
}

/** Advance until the driver settles, returning the number of frames used. */
function settle(scheduler: ManualScheduler, driver: MotionDriver, maxFrames = 400): number {
  let frames = 0;
  while (driver.isRunning() && frames < maxFrames) {
    scheduler.advance(16);
    frames += 1;
  }
  return frames;
}

describe("spring driver", () => {
  it("starts immediately and is the value's active driver", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = spring(value, 100, { scheduler });

    expect(driver.isRunning()).toBe(true);
    expect(isDriven(value)).toBe(true);
  });

  it("approaches the target frame by frame and settles exactly on it", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = spring(value, 100, { scheduler });

    advanceFrames(scheduler, 5);
    const midway = value.get();
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(100);

    const frames = settle(scheduler, driver);
    expect(frames).toBeGreaterThan(1);
    expect(value.get()).toBe(100);
    expect(driver.isRunning()).toBe(false);
    expect(isDriven(value)).toBe(false);
  });

  it("reports its analytic velocity through the value (v0.2 getVelocity)", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = spring(value, 100, { scheduler });

    expect(value.getVelocity()).toBe(0);

    advanceFrames(scheduler, 4);
    expect(value.getVelocity()).toBeGreaterThan(0);

    settle(scheduler, driver);
    // At rest the spring's own velocity is below restSpeed (0.01 units/s).
    expect(Math.abs(value.getVelocity())).toBeLessThan(0.01);
  });

  it("keeps the first frame still (delta 0) and then moves", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    spring(value, 100, { scheduler });

    scheduler.advance(16);
    expect(value.get()).toBe(0);

    scheduler.advance(16);
    expect(value.get()).toBeGreaterThan(0);
  });

  it("does not jump on the first frame after the scheduler was idle", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const first = spring(value, 100, { scheduler });
    settle(scheduler, first);
    expect(value.get()).toBe(100);

    // Idle: nothing scheduled, so a real browser runs no frames. The next
    // frame arrives seconds later and must still start from rest.
    spring(value, 0, { scheduler });
    scheduler.advance(3000);
    expect(value.get()).toBe(100);

    scheduler.advance(16);
    expect(value.get()).toBeLessThan(100);
    expect(value.get()).toBeGreaterThan(95);
  });

  it("rejects a structural MotionValue that motionValue() did not create", () => {
    const scheduler = new ManualScheduler();
    let current = 0;
    const custom = {
      get: (): number => current,
      set: (next: number): void => {
        current = next;
      },
      subscribe: (): (() => void) => () => {},
      getVelocity: (): number => 0,
    };

    expect(() => spring(custom, 1, { scheduler })).toThrow(MotionParameterError);
    expect(() => spring(custom, 1, { scheduler })).toThrow(/motionValue\(\)/);
    expect(isDriven(custom)).toBe(false);
  });

  it("stops where it is and does not write again", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = spring(value, 100, { scheduler });

    advanceFrames(scheduler, 5);
    const position = value.get();
    expect(position).toBeGreaterThan(0);

    driver.stop();
    expect(driver.isRunning()).toBe(false);
    expect(isDriven(value)).toBe(false);

    advanceFrames(scheduler, 20);
    expect(value.get()).toBe(position);
  });

  it("restarts from the current value and retained velocity", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = spring(value, 100, { scheduler, ...UNDERDAMPED });

    advanceFrames(scheduler, 6);
    const position = value.get();
    const velocity = readVelocity(driver);
    expect(Math.abs(velocity)).toBeGreaterThan(0.5);

    driver.stop();
    driver.start();
    expect(driver.isRunning()).toBe(true);

    scheduler.advance(16);
    const expected = solveSpring(UNDERDAMPED, position, velocity, 100, 0.016);
    expect(value.get()).toBeCloseTo(expected.x, 9);
  });

  it("snaps to the target and calls onComplete exactly once", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    let completions = 0;
    const driver = spring(value, 100, {
      scheduler,
      onComplete: () => {
        completions += 1;
      },
    });

    settle(scheduler, driver);
    expect(completions).toBe(1);

    advanceFrames(scheduler, 20);
    expect(completions).toBe(1);
    expect(value.get()).toBe(100);
  });

  it("does not call onComplete when stopped by the user", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    let completions = 0;
    const driver = spring(value, 100, {
      scheduler,
      onComplete: () => {
        completions += 1;
      },
    });

    advanceFrames(scheduler, 5);
    driver.stop();
    advanceFrames(scheduler, 50);
    expect(completions).toBe(0);
  });

  it("does not call onComplete when a successor interrupts it", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    let completions = 0;
    spring(value, 100, {
      scheduler,
      onComplete: () => {
        completions += 1;
      },
    });

    advanceFrames(scheduler, 5);
    settle(scheduler, spring(value, 200, { scheduler }));
    expect(completions).toBe(0);
    expect(value.get()).toBe(200);
  });

  it("stops when the user calls set() with an equal value (ADR-003 §3)", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = spring(value, 100, { scheduler });

    advanceFrames(scheduler, 5);
    const position = value.get();
    value.set(position);

    expect(driver.isRunning()).toBe(false);
    expect(isDriven(value)).toBe(false);

    advanceFrames(scheduler, 20);
    expect(value.get()).toBe(position);
  });

  it("is the only active driver: the second spring stops the first", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const first = spring(value, 100, { scheduler });

    advanceFrames(scheduler, 4);
    const position = value.get();
    const velocity = readVelocity(first);

    const second = spring(value, 300, { scheduler, ...UNDERDAMPED });
    expect(first.isRunning()).toBe(false);
    expect(second.isRunning()).toBe(true);

    scheduler.advance(16);
    expect(value.get()).toBeCloseTo(
      solveSpring(UNDERDAMPED, position, velocity, 300, 0.016).x,
      9,
    );
  });

  it("overshoots with an under-damped configuration", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    spring(value, 100, { scheduler, ...UNDERDAMPED });

    let peak = Number.NEGATIVE_INFINITY;
    for (let frame = 0; frame < 200; frame += 1) {
      scheduler.advance(16);
      peak = Math.max(peak, value.get());
      if (value.get() === 100) {
        break;
      }
    }
    expect(peak).toBeGreaterThan(100);
  });

  it("does not overshoot with an over-damped configuration", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    spring(value, 100, { scheduler, ...OVERDAMPED });

    let peak = Number.NEGATIVE_INFINITY;
    for (let frame = 0; frame < 200; frame += 1) {
      scheduler.advance(16);
      peak = Math.max(peak, value.get());
    }
    expect(peak).toBeLessThanOrEqual(100);
  });

  it("validates its target and its options", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    expect(() => spring(value, Number.NaN, { scheduler })).toThrow(MotionParameterError);
    expect(() => spring(value, 100, { scheduler, stiffness: 0 })).toThrow(MotionParameterError);
    expect(() => spring(value, 100, { scheduler, mass: -1 })).toThrow(MotionParameterError);
    expect(() => spring(value, 100, { scheduler, restSpeed: -1 })).toThrow(MotionParameterError);
    expect(isDriven(value)).toBe(false);
  });

  it("fails loudly when the default browser scheduler has no frame API", () => {
    const value = motionValue(0);
    expect(() => spring(value, 100)).toThrow(AnimationFrameUnavailableError);
    expect(isDriven(value)).toBe(false);
    expect(value.get()).toBe(0);
  });
});
