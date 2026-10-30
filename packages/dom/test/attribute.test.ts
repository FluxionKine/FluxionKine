// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { ManualScheduler, bind, motionValue, spring } from "@fluxionkine/core";
import type { MotionPlan } from "@fluxionkine/core";
import { bindAttribute, bindTransform } from "../src/index";

/** An element whose `setAttribute` counts writes, like the style counting setter. */
function countingElement(): {
  element: Element;
  writes: string[];
  attributes: Map<string, string>;
} {
  const writes: string[] = [];
  const attributes = new Map<string, string>();
  const element = {
    setAttribute(name: string, value: string): void {
      writes.push(`${name}=${value}`);
      attributes.set(name, value);
    },
  } as unknown as Element;
  return { element, writes, attributes };
}

describe("bindAttribute", () => {
  it("writes the value present at bind time", () => {
    const scheduler = new ManualScheduler();
    const { element, attributes } = countingElement();

    bindAttribute(element, "d", motionValue("M0 0 L1 1 Z"), { scheduler });

    expect(attributes.get("d")).toBe("M0 0 L1 1 Z");
  });

  it("coalesces several changes before a frame into one write", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingElement();
    const value = motionValue("M0 0 L0 0 Z");

    bindAttribute(element, "d", value, { scheduler });
    writes.length = 0;

    value.set("M1 1 L1 1 Z");
    value.set("M2 2 L2 2 Z");
    value.set("M3 3 L3 3 Z");
    expect(writes).toHaveLength(0);

    scheduler.advance(16);
    expect(writes).toEqual(["d=M3 3 L3 3 Z"]);
  });

  it("keeps one write per changing frame while driven (regression: no every-other-frame)", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingElement();
    const value = motionValue(0);

    bindAttribute(element, "cx", value, { scheduler });
    writes.length = 0;

    for (let frame = 0; frame < 8; frame += 1) {
      value.set(frame + 1);
      scheduler.advance(16);
    }

    expect(writes).toHaveLength(8);
  });

  it("skips a write whose text is unchanged", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingElement();
    const value = motionValue("M0 0 Z");

    bindAttribute(element, "d", value, { scheduler });
    writes.length = 0;

    value.set("M0 0 Z");
    scheduler.advance(16);

    expect(writes).toHaveLength(0);
  });

  it("stops writing and cancels a pending write when unbound", () => {
    const scheduler = new ManualScheduler();
    const { element, writes } = countingElement();
    const value = motionValue("M0 0 Z");

    const unbind = bindAttribute(element, "d", value, { scheduler });
    writes.length = 0;

    value.set("M1 1 Z");
    unbind();
    scheduler.advance(16);
    expect(writes).toHaveLength(0);

    value.set("M2 2 Z");
    scheduler.advance(16);
    expect(writes).toHaveLength(0);

    unbind(); // idempotent
  });

  it("follows a spring to the exact target", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const value = motionValue(0);

    bindAttribute(element, "aria-valuenow", value, { scheduler });
    spring(value, 500, { scheduler });
    for (let frame = 0; frame < 200; frame += 1) {
      scheduler.advance(16);
    }

    expect(element.getAttribute("aria-valuenow")).toBe("500");
  });
});

describe("bindTransform", () => {
  it("writes a transform string at bind time and on later frames", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const value = motionValue("translate(0px, 0px) rotate(0deg) scale(1)");

    bindTransform(element, value, { scheduler });

    expect(element.style.transform).toBe("translate(0px, 0px) rotate(0deg) scale(1)");

    value.set("translate(10px, 4px) rotate(90deg) scale(1.5)");
    scheduler.advance(16);

    expect(element.style.transform).toBe("translate(10px, 4px) rotate(90deg) scale(1.5)");
  });

  it("composes with bind(): a plan feeds a MotionValue the binding owns", () => {
    // The composition pattern M4-01 requires: no derived MotionValue, just a
    // one-way transform subscription feeding a value bound to the DOM.
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const progress = motionValue(0);
    const transform = motionValue("translate(0px, 0px) rotate(0deg) scale(1)");
    const plan: MotionPlan<string> = {
      sample: (t: number): string =>
        `translate(${t * 100}px, 0px) rotate(${t * 45}deg) scale(${1 + t * 0.5})`,
    };

    bindTransform(element, transform, { scheduler });
    bind(progress, plan, (text: string): void => transform.set(text));

    progress.set(0.5);
    scheduler.advance(16);

    expect(element.style.transform).toBe("translate(50px, 0px) rotate(22.5deg) scale(1.25)");
  });

  it("unbinding stops the driven value from touching the element", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElement("div");
    const value = motionValue("translate(0px, 0px)");

    const unbind = bindTransform(element, value, { scheduler });
    unbind();

    value.set("translate(9px, 9px)");
    scheduler.advance(16);

    expect(element.style.transform).toBe("translate(0px, 0px)");
  });

  it("works with an SVG element", () => {
    const scheduler = new ManualScheduler();
    const element = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const value = motionValue("translate(3px, 3px)");

    bindTransform(element, value, { scheduler });

    expect(element.style.transform).toBe("translate(3px, 3px)");
  });
});
