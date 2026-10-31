// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { ManualScheduler, motionValue, spring } from "@fluxionkine/core";
import type { FrameTask, Scheduler } from "@fluxionkine/core";
import { bindStyle } from "../src/index";

/** An element whose `style` counts every write (the card's "counting setter"). */
function countingTarget(): {
  element: HTMLElement;
  writes: string[];
  style: Record<string, string>;
} {
  const writes: string[] = [];
  const style: Record<string, string> = {};
  const watched = new Proxy(style, {
    set(target, property, value: unknown): boolean {
      const key = String(property);
      const text = String(value);
      writes.push(`${key}=${text}`);
      target[key] = text;
      return true;
    },
  });
  return { element: { style: watched } as unknown as HTMLElement, writes, style };
}

describe("bindStyle", () => {
  it("writes the value present at bind time, appending the unit to numbers", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");

    bindStyle(element, "left", motionValue(24), { unit: "px", scheduler });

    expect(element.style.left).toBe("24px");
  });

  it("writes strings verbatim and never appends the unit to them", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");

    bindStyle(element, "transform", motionValue("translate3d(4px, 0, 0)"), {
      unit: "px",
      scheduler,
    });

    expect(element.style.transform).toBe("translate3d(4px, 0, 0)");
  });

  it("writes numbers without a unit when none is given", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");

    bindStyle(element, "opacity", motionValue(0.5), { scheduler });

    expect(element.style.opacity).toBe("0.5");
  });

  it("defers frame-driven changes to the scheduler's render phase", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const value = motionValue(0);
    bindStyle(element, "left", value, { unit: "px", scheduler });
    expect(element.style.left).toBe("0px");

    value.set(40);
    expect(element.style.left).toBe("0px");

    const log: string[] = [];
    scheduler.schedule(() => {
      log.push(`update:${element.style.left}`);
    }, "update");
    scheduler.schedule(() => {
      log.push(`render:${element.style.left}`);
    }, "render");

    scheduler.advance(16);

    // The update phase still sees the previous paint; the write lands in render.
    expect(log).toEqual(["update:0px", "render:40px"]);
    expect(element.style.left).toBe("40px");
  });

  it("paints a driver's first move in the same frame it was computed", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingTarget();
    const value = motionValue(0);
    bindStyle(element, "left", value, { unit: "px", scheduler });
    spring(value, 100, { scheduler });

    scheduler.advance(16); // first frame: delta 0, nothing moves
    expect(writes).toEqual(["left=0px"]);

    scheduler.advance(16); // the driver moves in update; render paints it now
    expect(writes).toHaveLength(2);
    expect(writes[1]).toBe(`left=${value.get()}px`);
  });

  it("coalesces several changes in one frame into a single write", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingTarget();
    const value = motionValue(0);
    bindStyle(element, "left", value, { unit: "px", scheduler });
    expect(writes).toEqual(["left=0px"]);

    value.set(10);
    value.set(20);
    value.set(30);
    scheduler.advance(16);

    expect(writes).toEqual(["left=0px", "left=30px"]);
  });

  it("skips the DOM write when the serialized value is unchanged", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingTarget();
    const value = motionValue<number | string>(10);
    bindStyle(element, "left", value, { unit: "px", scheduler });
    expect(writes).toEqual(["left=10px"]);

    // Different JS value, same DOM text: no write.
    value.set("10px");
    scheduler.advance(16);
    expect(writes).toEqual(["left=10px"]);

    // Different text: one write.
    value.set(11);
    scheduler.advance(16);
    expect(writes).toEqual(["left=10px", "left=11px"]);
  });

  it("unsubscribes and cancels a pending write on unbind", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const value = motionValue(0);
    const unbind = bindStyle(element, "left", value, { unit: "px", scheduler });

    value.set(50); // schedules a render write
    unbind(); // cancels it

    scheduler.advance(16);
    expect(element.style.left).toBe("0px");

    value.set(90); // no listener left
    scheduler.advance(16);
    expect(element.style.left).toBe("0px");

    unbind(); // idempotent
  });

  it("cancels the scheduled frame task on unbind", () => {
    const manual = new ManualScheduler();
    const cancelled: FrameTask[] = [];
    const scheduler: Scheduler = {
      schedule: (task: FrameTask, phase?: "update" | "render"): void => {
        manual.schedule(task, phase);
      },
      cancel: (task: FrameTask): void => {
        cancelled.push(task);
        manual.cancel(task);
      },
    };
    const element = document.createElement("div");
    const value = motionValue(0);
    const unbind = bindStyle(element, "left", value, { scheduler });

    value.set(10);
    expect(cancelled).toHaveLength(0);

    unbind();
    expect(cancelled).toHaveLength(1);

    scheduler.cancel(cancelled[0] as FrameTask); // no throw
  });

  it("writes on consecutive frames while a spring keeps changing the value", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingTarget();
    const value = motionValue(0);
    bindStyle(element, "left", value, { unit: "px", scheduler });
    expect(writes).toHaveLength(1); // initial

    const driver = spring(value, 100, { scheduler, stiffness: 100, damping: 20, mass: 1 });
    // Frame 1 has delta 0 (no change); frames 2..10 each move the value and,
    // since the ADR-006 §3 amendment, each is painted in the frame it moved.
    // Every-other-frame batching (the bug this guards against) would produce
    // roughly half as many writes.
    for (let frame = 0; frame < 10; frame += 1) {
      scheduler.advance(16);
    }
    expect(driver.isRunning()).toBe(true);
    expect(writes.length - 1).toBe(9);
    expect(writes.at(-1)).toBe(`left=${value.get()}px`);
  });

  it("stops writing after unbind once a write has already landed", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingTarget();
    const value = motionValue(0);
    const unbind = bindStyle(element, "left", value, { unit: "px", scheduler });

    value.set(10);
    scheduler.advance(16); // write lands, the frame task keeps its slot
    expect(writes).toEqual(["left=0px", "left=10px"]);

    unbind();
    value.set(20);
    scheduler.advance(16);
    scheduler.advance(16);
    expect(writes).toEqual(["left=0px", "left=10px"]);
  });

  it("carries a spring's value into the DOM through the render phase", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const value = motionValue(0);
    bindStyle(element, "left", value, { unit: "px", scheduler });

    const driver = spring(value, 100, { scheduler, stiffness: 100, damping: 10, mass: 1 });

    let frames = 0;
    while (driver.isRunning() && frames < 400) {
      scheduler.advance(16);
      frames += 1;
    }
    // The final target is written in the render phase of the following frame.
    scheduler.advance(16);

    expect(value.get()).toBe(100);
    expect(element.style.left).toBe("100px");
  });
});
