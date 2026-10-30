import { describe, expect, it } from "vitest";

import type { MotionDriver, MotionPlan } from "../src/types";
import { bind } from "../src/bind";
import { spring } from "../src/drivers/spring";
import { createNumberPlan } from "../src/plans/number";
import { ManualScheduler } from "../src/scheduler/manual";
import { motionValue } from "../src/value/motion-value";
import { advanceFrames } from "./helpers";

describe("bind", () => {
  it("calls the sink immediately with the sampled current value", () => {
    const source = motionValue(0.25);
    const seen: number[] = [];

    bind(source, createNumberPlan(0, 100), (value) => {
      seen.push(value);
    });

    expect(seen).toEqual([25]);
  });

  it("calls the sink on every change and stops after unsubscribe", () => {
    const source = motionValue(0);
    const seen: number[] = [];
    const unsubscribe = bind(source, createNumberPlan(0, 10), (value) => {
      seen.push(value);
    });

    source.set(0.5);
    source.set(1);
    expect(seen).toEqual([0, 5, 10]);

    unsubscribe();
    source.set(0);
    expect(seen).toEqual([0, 5, 10]);

    // Idempotent, like the underlying subscription.
    unsubscribe();
  });

  it("samples the plan on every call: no cached result, no derived value", () => {
    let samples = 0;
    const plan: MotionPlan<number> = {
      sample: (t: number): number => {
        samples += 1;
        return t * 2;
      },
    };
    const source = motionValue(0);
    const seen: number[] = [];

    const unsubscribe = bind(source, plan, (value) => {
      seen.push(value);
    });
    expect(samples).toBe(1);

    source.set(1);
    source.set(2);
    expect(samples).toBe(3);

    unsubscribe();
    source.set(3);
    expect(samples).toBe(3);
    expect(seen).toEqual([0, 2, 4]);
  });

  it("passes out-of-range progress straight to the plan", () => {
    const source = motionValue(1.08);
    const seen: number[] = [];
    bind(source, createNumberPlan(0, 100), (value) => {
      seen.push(value);
    });
    expect(seen[0]).toBeCloseTo(108, 9);
  });

  it("composes spring -> MotionValue -> NumberPlan -> sink", () => {
    const scheduler = new ManualScheduler();
    const progress = motionValue(0);
    const rendered: number[] = [];
    bind(progress, createNumberPlan(0, 100), (value) => {
      rendered.push(value);
    });
    expect(rendered).toEqual([0]);

    const driver: MotionDriver = spring(progress, 1, {
      scheduler,
      stiffness: 100,
      damping: 10,
      mass: 1,
    });

    let frames = 0;
    while (driver.isRunning() && frames < 400) {
      scheduler.advance(16);
      frames += 1;
    }

    // The under-damped spring overshoots: the plan extrapolates, never clamps.
    expect(Math.max(...rendered)).toBeGreaterThan(100);
    expect(progress.get()).toBe(1);
    expect(rendered[rendered.length - 1]).toBe(100);
    expect(rendered.length).toBeGreaterThan(10);
  });
});
