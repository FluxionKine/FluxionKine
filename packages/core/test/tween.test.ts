import { describe, expect, it } from "vitest";

import type { MotionDriver, NamedEasing } from "../src/types";
import { MotionParameterError } from "../src/internal/errors";
import { isDriven, type ActiveDriver } from "../src/internal/ownership";
import { spring } from "../src/drivers/spring";
import { tween } from "../src/drivers/tween";
import { solveSpring, type SpringPhysics } from "../src/drivers/spring-solver";
import { resolveEasing } from "../src/easing/named";
import { ManualScheduler } from "../src/scheduler/manual";
import { motionValue } from "../src/value/motion-value";
import { advanceFrames } from "./helpers";

/** Internal velocity, not part of the public `MotionDriver` type (M1-07). */
function readVelocity(driver: MotionDriver): number {
  return (driver as unknown as ActiveDriver).velocity();
}

describe("tween driver", () => {
  it("rejects a structural MotionValue that motionValue() did not create", () => {
    const scheduler = new ManualScheduler();
    const custom = {
      get: (): number => 0,
      set: (): void => {},
      subscribe: (): (() => void) => () => {},
      getVelocity: (): number => 0,
    };
    expect(() => tween(custom, 1, { scheduler })).toThrow(MotionParameterError);
    expect(isDriven(custom)).toBe(false);
  });

  it("starts immediately, runs and owns the value", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler });

    expect(driver.isRunning()).toBe(true);
    expect(isDriven(value)).toBe(true);
  });

  it("interpolates linearly and finishes exactly on the target", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler, duration: 160, easing: "linear" });

    // First frame: delta 0, so the value has not moved yet.
    scheduler.advance(16);
    expect(value.get()).toBe(0);

    advanceFrames(scheduler, 5); // elapsed = 80 ms of a 160 ms tween
    expect(value.get()).toBe(50);
    expect(driver.isRunning()).toBe(true);

    advanceFrames(scheduler, 5); // elapsed = 160 ms -> complete
    expect(value.get()).toBe(100);
    expect(driver.isRunning()).toBe(false);
    expect(isDriven(value)).toBe(false);
  });

  it("defaults to a 300 ms duration", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler });

    advanceFrames(scheduler, 19); // elapsed = 18 * 16 = 288 ms
    expect(driver.isRunning()).toBe(true);

    scheduler.advance(16); // elapsed = 304 ms
    expect(driver.isRunning()).toBe(false);
    expect(value.get()).toBe(100);
  });

  it("defaults to ease-out", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    tween(value, 100, { scheduler, duration: 160 });

    advanceFrames(scheduler, 6); // elapsed = 80 ms -> p = 0.5
    // ease-out(0.5) = 0.684643187427, not 0.5.
    expect(Math.abs(value.get() - 68.4643187427)).toBeLessThan(1e-3);
  });

  it("accepts a custom easing function", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    tween(value, 100, { scheduler, duration: 160, easing: (t) => t * t });

    advanceFrames(scheduler, 6); // p = 0.5 -> 0.25
    expect(value.get()).toBe(25);
  });

  it("writes the exact target even if the easing does not end at 1", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler, duration: 160, easing: () => 0.9 });

    advanceFrames(scheduler, 6);
    expect(value.get()).toBe(90);

    advanceFrames(scheduler, 5);
    expect(value.get()).toBe(100);
    expect(driver.isRunning()).toBe(false);
  });

  it("completes synchronously when duration is 0", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    let completions = 0;
    const driver = tween(value, 42, {
      scheduler,
      duration: 0,
      onComplete: () => {
        completions += 1;
      },
    });

    expect(value.get()).toBe(42);
    expect(driver.isRunning()).toBe(false);
    expect(isDriven(value)).toBe(false);
    expect(completions).toBe(1);

    advanceFrames(scheduler, 5);
    expect(value.get()).toBe(42);
    expect(completions).toBe(1);
  });

  it("keeps position and velocity when stopped", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler, duration: 1000, easing: "linear" });

    advanceFrames(scheduler, 6); // elapsed = 80 ms
    const position = value.get();
    const velocity = readVelocity(driver);
    expect(position).toBeCloseTo(8, 6);
    // 100 units over 1 s. The central difference carries the solver's residual,
    // so ADR-008's 1e-4 relative accuracy is the honest tolerance.
    expect(velocity).toBeCloseTo(100, 3);

    driver.stop();
    expect(readVelocity(driver)).toBe(velocity);

    advanceFrames(scheduler, 10);
    expect(value.get()).toBe(position);
    expect(driver.isRunning()).toBe(false);
  });

  it("is stopped by a user set() with an equal value (ADR-003 §3)", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler, duration: 160 });

    advanceFrames(scheduler, 5);
    const position = value.get();
    value.set(position);

    expect(driver.isRunning()).toBe(false);
    expect(isDriven(value)).toBe(false);

    advanceFrames(scheduler, 20);
    expect(value.get()).toBe(position);
  });

  it("calls onComplete exactly once", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    let completions = 0;
    const driver = tween(value, 100, {
      scheduler,
      duration: 160,
      onComplete: () => {
        completions += 1;
      },
    });

    advanceFrames(scheduler, 11);
    expect(completions).toBe(1);
    advanceFrames(scheduler, 20);
    expect(completions).toBe(1);
    expect(driver.isRunning()).toBe(false);
  });

  it("rejects invalid parameters", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);

    expect(() => tween(value, Number.NaN, { scheduler })).toThrow(MotionParameterError);
    expect(() => tween(value, 100, { scheduler, duration: -1 })).toThrow(MotionParameterError);
    expect(() => tween(value, 100, { scheduler, duration: Number.NaN })).toThrow(
      MotionParameterError,
    );
    expect(() => tween(value, 100, { scheduler, duration: Number.POSITIVE_INFINITY })).toThrow(
      MotionParameterError,
    );
    expect(() =>
      tween(value, 100, { scheduler, easing: "bounce" as NamedEasing }),
    ).toThrow(MotionParameterError);
    expect(isDriven(value)).toBe(false);
  });

  it("throws a typed error when a custom easing returns a non-finite value", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler, duration: 160, easing: () => Number.NaN });

    expect(() => scheduler.advance(16)).toThrow(MotionParameterError);
    expect(driver.isRunning()).toBe(false);
    expect(value.get()).toBe(0);
  });

  it("hands its velocity over to a spring (M1-07)", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const easing = resolveEasing("ease");
    const duration = 1000;
    const target = 300;
    const tweenDriver = tween(value, target, { scheduler, duration, easing });

    advanceFrames(scheduler, 5); // elapsed = 64 ms
    const position = value.get();
    const velocity = readVelocity(tweenDriver);

    // ADR-008 §5: central difference on progress, h = 1e-4, samples clamped.
    const h = 1e-4;
    const progress = 64 / duration;
    const expectedVelocity =
      ((easing(progress + h) - easing(progress - h)) / (2 * h)) * (target - 0) / (duration / 1000);
    expect(velocity).toBeCloseTo(expectedVelocity, 9);

    const physics: SpringPhysics = { stiffness: 120, damping: 20, mass: 1 };
    const springDriver = spring(value, 600, { scheduler, ...physics });
    expect(tweenDriver.isRunning()).toBe(false);

    scheduler.advance(16);
    const expected = solveSpring(physics, position, expectedVelocity, 600, 0.016).x;
    expect(value.get()).toBeCloseTo(expected, 6);

    // The hand-off is what makes the difference: from rest the spring would lag.
    const fromRest = solveSpring(physics, position, 0, 600, 0.016).x;
    expect(Math.abs(value.get() - fromRest)).toBeGreaterThan(1e-3);
    expect(springDriver.isRunning()).toBe(true);
  });

  it("reports a live velocity through the value (v0.2 getVelocity)", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    tween(value, 100, { scheduler, duration: 1000, easing: "linear" });

    advanceFrames(scheduler, 6); // elapsed = 80 ms
    // 100 units over 1 s, linear easing: 100 units/s.
    expect(value.getVelocity()).toBeCloseTo(100, 3);
  });

  it("reports zero velocity once it has completed", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    const driver = tween(value, 100, { scheduler, duration: 1000, easing: "linear" });

    while (driver.isRunning()) {
      scheduler.advance(16);
    }

    expect(value.get()).toBe(100);
    expect(value.getVelocity()).toBe(0);
  });

  it("reports the opposite sign after a mid-flight reversal", () => {
    const scheduler = new ManualScheduler();
    const value = motionValue(0);
    tween(value, 100, { scheduler, duration: 1000, easing: "linear" });

    advanceFrames(scheduler, 6);
    expect(value.getVelocity()).toBeGreaterThan(0);

    const from = value.get();
    tween(value, 0, { scheduler, duration: 1000, easing: "linear" });
    advanceFrames(scheduler, 2);

    expect(value.getVelocity()).toBeLessThan(0);
    // -from distance over 1 s.
    expect(value.getVelocity()).toBeCloseTo(-from, 3);
  });
});
