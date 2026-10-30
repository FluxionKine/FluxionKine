import { describe, expect, it } from "vitest";

import * as core from "../src/index";
import type {
  DriverOptions,
  EasingFunction,
  FrameInfo,
  FramePhase,
  FrameTask,
  MotionDriver,
  MotionPlan,
  MotionValue,
  NamedEasing,
  Scheduler,
  SpringOptions,
  TweenOptions,
} from "../src/index";

/** Compile-time check that every documented type is reachable from index.ts. */
function typeSurface(): void {
  const value: MotionValue<number> = core.motionValue(0);
  const plan: MotionPlan<number> = core.createNumberPlan(0, 1);
  const phase: FramePhase = "update";
  const frame: FrameInfo = { time: 0, delta: 0 };
  const task: FrameTask = (info: FrameInfo): boolean => info.time >= frame.time;
  const scheduler: Scheduler = new core.ManualScheduler();
  scheduler.schedule(task, phase);
  const driverOptions: DriverOptions = { scheduler };
  const springOptions: SpringOptions = { ...driverOptions, stiffness: 170 };
  const tweenOptions: TweenOptions = { ...driverOptions, duration: 300 };
  const easing: EasingFunction = (t: number): number => t;
  const named: NamedEasing = "ease";
  const driver: MotionDriver = core.spring(value, 1, springOptions);
  driver.stop();
  const other: MotionDriver = core.tween(value, 1, { ...tweenOptions, easing: named });
  other.stop();
  void plan.sample(0.5);
  void easing(0.5);
}

describe("public API surface (M1-09)", () => {
  it("exports exactly the documented runtime names", () => {
    expect(Object.keys(core).sort()).toEqual([
      "BrowserScheduler",
      "ManualScheduler",
      "bind",
      "createNumberPlan",
      "getDefaultScheduler",
      "motionValue",
      "spring",
      "tween",
    ]);
  });

  it("exports working implementations, not just names", () => {
    expect(typeof core.motionValue).toBe("function");
    expect(typeof core.spring).toBe("function");
    expect(typeof core.tween).toBe("function");
    expect(typeof core.createNumberPlan).toBe("function");
    expect(typeof core.bind).toBe("function");
    expect(typeof core.getDefaultScheduler).toBe("function");
    expect(new core.ManualScheduler().time).toBe(0);
    expect(typeof core.BrowserScheduler).toBe("function");
  });

  it("re-exports every documented type (type-level check)", () => {
    typeSurface();
    expect(true).toBe(true);
  });
});
