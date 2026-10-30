import { describe, expect, it } from "vitest";

import { AnimationFrameUnavailableError, MotionParameterError } from "../src/internal/errors";
import { BrowserScheduler } from "../src/scheduler/browser";
import { getDefaultScheduler } from "../src/scheduler/default";
import { ManualScheduler } from "../src/scheduler/manual";
import { installFakeAnimationFrame } from "./helpers";

describe("ManualScheduler", () => {
  it("runs every update task before any render task", () => {
    const scheduler = new ManualScheduler();
    const log: string[] = [];

    scheduler.schedule(() => {
      log.push("update:first");
    }, "update");
    scheduler.schedule(() => {
      log.push("render:first");
    }, "render");
    scheduler.schedule(() => {
      log.push("update:second");
    }, "update");

    scheduler.advance(16);
    expect(log).toEqual(["update:first", "update:second", "render:first"]);
  });

  it("defaults to the update phase", () => {
    const scheduler = new ManualScheduler();
    const log: string[] = [];
    scheduler.schedule(() => {
      log.push("default");
    });
    scheduler.schedule(() => {
      log.push("render");
    }, "render");

    scheduler.advance(16);
    expect(log).toEqual(["default", "render"]);
  });

  it("defers tasks registered during a frame to the next frame", () => {
    const scheduler = new ManualScheduler();
    const log: string[] = [];

    const late = (): boolean => {
      log.push("late");
      return true;
    };
    let scheduled = false;
    scheduler.schedule(() => {
      log.push("first");
      if (!scheduled) {
        scheduled = true;
        scheduler.schedule(late, "update");
        // Even a render task must not run in this frame's render phase.
        scheduler.schedule(() => {
          log.push("late-render");
        }, "render");
      }
      return true;
    }, "update");
    scheduler.schedule(() => {
      log.push("render");
    }, "render");

    scheduler.advance(16);
    expect(log).toEqual(["first", "render"]);

    scheduler.advance(16);
    expect(log).toEqual(["first", "render", "first", "late", "render", "late-render"]);
  });

  it("removes a task that returns false after this frame", () => {
    const scheduler = new ManualScheduler();
    let runs = 0;
    scheduler.schedule(() => {
      runs += 1;
      return false;
    });

    scheduler.advance(16);
    scheduler.advance(16);
    scheduler.advance(16);
    expect(runs).toBe(1);
  });

  it("cancelling inside a frame prevents the cancelled task from running", () => {
    const scheduler = new ManualScheduler();
    const log: string[] = [];

    const later = (): void => {
      log.push("later");
    };
    scheduler.schedule(() => {
      log.push("first");
      scheduler.cancel(later);
    }, "update");
    scheduler.schedule(later, "update");
    scheduler.schedule(() => {
      log.push("render");
    }, "render");

    scheduler.advance(16);
    expect(log).toEqual(["first", "render"]);
  });

  it("cancelling the only task releases the scheduler without running it", () => {
    const scheduler = new ManualScheduler();
    let runs = 0;
    const task = (): void => {
      runs += 1;
    };
    scheduler.schedule(task);
    scheduler.cancel(task);
    scheduler.advance(16);
    expect(runs).toBe(0);

    // Cancelling an unknown task is a no-op.
    scheduler.cancel(task);
    expect(runs).toBe(0);
  });

  it("runs a task scheduled twice only once per frame", () => {
    const scheduler = new ManualScheduler();
    let runs = 0;
    const task = (): boolean => {
      runs += 1;
      return true;
    };
    scheduler.schedule(task);
    scheduler.schedule(task);
    scheduler.advance(16);
    expect(runs).toBe(1);
  });

  it("reports delta 0 on the first frame and clamps later deltas to 40 ms", () => {
    const scheduler = new ManualScheduler();
    const deltas: number[] = [];
    scheduler.schedule((frame) => {
      deltas.push(frame.delta);
      return true;
    });

    scheduler.advance(16);
    scheduler.advance(1000);
    scheduler.advance(16);

    expect(deltas).toEqual([0, 40, 16]);
  });

  it("keeps time advancing by the full step even when delta is clamped", () => {
    const scheduler = new ManualScheduler();
    const times: number[] = [];
    scheduler.schedule((frame) => {
      times.push(frame.time);
      return true;
    });

    expect(scheduler.time).toBe(0);
    scheduler.advance(16);
    scheduler.advance(1000);
    expect(times).toEqual([16, 1016]);
    expect(scheduler.time).toBe(1016);
  });

  it("rejects a non-finite or negative advance", () => {
    const scheduler = new ManualScheduler();
    expect(() => scheduler.advance(Number.NaN)).toThrow(MotionParameterError);
    expect(() => scheduler.advance(-1)).toThrow(MotionParameterError);
    expect(() => scheduler.advance(Number.POSITIVE_INFINITY)).toThrow(MotionParameterError);
  });

  it("accepts advance(0) as a flush without moving time", () => {
    const scheduler = new ManualScheduler();
    let runs = 0;
    scheduler.schedule(() => {
      runs += 1;
    });
    scheduler.advance(0);
    expect(runs).toBe(1);
    expect(scheduler.time).toBe(0);
  });
});

describe("BrowserScheduler", () => {
  it("requests frames through globalThis.requestAnimationFrame", () => {
    const fake = installFakeAnimationFrame();
    try {
      const scheduler = new BrowserScheduler();
      const deltas: number[] = [];
      const task = (frame: { delta: number }): boolean => {
        deltas.push(frame.delta);
        return true;
      };

      scheduler.schedule(task, "update");
      expect(fake.requests).toBe(1);

      fake.run(1000);
      expect(deltas).toEqual([0]);

      fake.run(2000);
      expect(deltas).toEqual([0, 40]);

      fake.run(2016);
      expect(deltas).toEqual([0, 40, 16]);

      scheduler.cancel(task);
    } finally {
      fake.restore();
    }
  });

  it("does not request a frame when it goes idle", () => {
    const fake = installFakeAnimationFrame();
    try {
      const scheduler = new BrowserScheduler();
      let runs = 0;
      scheduler.schedule(() => {
        runs += 1;
        return false;
      });

      expect(fake.requests).toBe(1);
      fake.run(1000);
      expect(runs).toBe(1);
      expect(fake.requests).toBe(1);
      expect(fake.pending).toBe(false);

      fake.run(2000);
      expect(fake.requests).toBe(1);
    } finally {
      fake.restore();
    }
  });

  it("cancels a queued frame when the last task is cancelled while idle", () => {
    const fake = installFakeAnimationFrame();
    try {
      const scheduler = new BrowserScheduler();
      const task = (): void => {};
      scheduler.schedule(task);
      expect(fake.pending).toBe(true);

      scheduler.cancel(task);
      expect(fake.cancels).toBe(1);
      expect(fake.pending).toBe(false);
    } finally {
      fake.restore();
    }
  });

  it("throws only when scheduled, not at import time", () => {
    const host = globalThis as unknown as { requestAnimationFrame?: unknown };
    expect(host.requestAnimationFrame).toBeUndefined();

    // Constructing is safe without a frame API.
    const scheduler = new BrowserScheduler();
    expect(scheduler.time).toBe(0);
    expect(() => scheduler.schedule(() => true)).toThrow(AnimationFrameUnavailableError);
  });
});

describe("getDefaultScheduler", () => {
  it("returns one shared BrowserScheduler instance", () => {
    const first = getDefaultScheduler();
    const second = getDefaultScheduler();
    expect(second).toBe(first);
    expect(first).toBeInstanceOf(BrowserScheduler);
  });
});
