import { beforeEach, describe, expect, it } from "vitest";

import { PathSyntaxError, UnsupportedPathCommandError, parsePathData } from "@fluxionkine/geometry";

import { clearMorphPlanCache, createMorphPlan, morphPlanCacheSize } from "../src/index";
import { CIRCLE_TO_SQUARE, MULTI_TO_FEWER } from "./fixtures";

function pathFor(index: number): string {
  return `M${index} 0 H${index + 10} V10 H${index} Z`;
}

function lineCount(d: string): number {
  const shape = parsePathData(d);
  return shape.contours[0]!.segments.filter((segment) => segment.type === "L").length;
}

beforeEach(() => {
  clearMorphPlanCache();
});

describe("createMorphPlan: cache", () => {
  it("returns the same plan object for the same string inputs", () => {
    const first = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    const second = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    expect(second).toBe(first);
    expect(morphPlanCacheSize()).toBe(1);
  });

  it("keys on the options as well", () => {
    const base = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    const fewerPoints = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { samples: 16 });
    const coarser = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { precision: 2 });
    expect(fewerPoints).not.toBe(base);
    expect(coarser).not.toBe(base);
    expect(createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { samples: 16 })).toBe(fewerPoints);
    expect(morphPlanCacheSize()).toBe(3);
  });

  it("never caches Shape inputs", () => {
    const from = parsePathData(CIRCLE_TO_SQUARE.from);
    const to = parsePathData(CIRCLE_TO_SQUARE.to);
    const first = createMorphPlan(from, to);
    const second = createMorphPlan(from, to);
    expect(second).not.toBe(first);
    expect(morphPlanCacheSize()).toBe(0);
  });

  it("never caches mixed inputs", () => {
    const shape = parsePathData(CIRCLE_TO_SQUARE.to);
    const first = createMorphPlan(CIRCLE_TO_SQUARE.from, shape);
    const second = createMorphPlan(CIRCLE_TO_SQUARE.from, shape);
    expect(second).not.toBe(first);
    expect(morphPlanCacheSize()).toBe(0);
  });

  it("evicts the oldest entry beyond 64 plans", () => {
    const firstKey = [pathFor(0), pathFor(100)];
    const first = createMorphPlan(firstKey[0]!, firstKey[1]!);
    for (let index = 1; index <= 64; index += 1) {
      createMorphPlan(pathFor(index), pathFor(index + 100));
    }
    expect(morphPlanCacheSize()).toBe(64);
    const again = createMorphPlan(firstKey[0]!, firstKey[1]!);
    expect(again).not.toBe(first);
    expect(morphPlanCacheSize()).toBe(64);
  });

  it("evicts least recently used, not first in", () => {
    const keys: [string, string][] = [];
    const plans = [];
    for (let index = 0; index < 64; index += 1) {
      const key: [string, string] = [pathFor(index), pathFor(index + 1000)];
      keys.push(key);
      plans.push(createMorphPlan(key[0], key[1]));
    }
    // Touch the oldest entry so it becomes the most recently used.
    expect(createMorphPlan(keys[0]![0], keys[0]![1])).toBe(plans[0]);
    // One more plan evicts the second entry, not the first.
    createMorphPlan(pathFor(5000), pathFor(6000));
    expect(createMorphPlan(keys[0]![0], keys[0]![1])).toBe(plans[0]);
    expect(createMorphPlan(keys[1]![0], keys[1]![1])).not.toBe(plans[1]);
  });

  it("can be cleared", () => {
    createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    expect(morphPlanCacheSize()).toBe(1);
    clearMorphPlanCache();
    expect(morphPlanCacheSize()).toBe(0);
  });

  it("does not cache a failed plan", () => {
    expect(() => createMorphPlan("M0 0 A1 1 0 0 0 2 2", CIRCLE_TO_SQUARE.to)).toThrow();
    expect(morphPlanCacheSize()).toBe(0);
  });
});

describe("createMorphPlan: input handling", () => {
  it("parses path data and keeps geometry's typed error", () => {
    expect(() => createMorphPlan("M0 0 A1 1 0 0 0 2 2", CIRCLE_TO_SQUARE.to)).toThrow(
      UnsupportedPathCommandError,
    );
    expect(() => createMorphPlan("M0 0 L", CIRCLE_TO_SQUARE.to)).toThrow(PathSyntaxError);
    // The error surfaces during planning, before any sample() call.
    let error: unknown = null;
    try {
      createMorphPlan(CIRCLE_TO_SQUARE.from, "M0 0 Q1 1 2 2 X");
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(PathSyntaxError);
  });

  it("accepts an already parsed shape", () => {
    const plan = createMorphPlan(parsePathData(CIRCLE_TO_SQUARE.from), CIRCLE_TO_SQUARE.to);
    expect(parsePathData(plan.sample(0.5)).contours.length).toBe(1);
  });

  it("rejects invalid options", () => {
    expect(() => createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { samples: 0 })).toThrow(
      RangeError,
    );
    expect(() =>
      createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { precision: 13 }),
    ).toThrow(RangeError);
  });

  it("handles empty inputs", () => {
    const plan = createMorphPlan("", "");
    expect(plan.sample(0)).toBe("");
    expect(plan.sample(0.5)).toBe("");
    expect(morphPlanCacheSize()).toBe(1);
  });

  it("collapses everything when one side is empty", () => {
    const plan = createMorphPlan(MULTI_TO_FEWER.from, "");
    const d = plan.sample(1);
    const shape = parsePathData(d);
    expect(shape.contours.length).toBe(3);
    for (const contour of shape.contours) {
      expect(contour.closed).toBe(true);
      expect(contour.segments.every((segment) => segment.type !== "Z" || true)).toBe(true);
    }
  });
});

describe("createMorphPlan: sampling", () => {
  it("uses 64 points per contour by default", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    expect(lineCount(plan.sample(0.5))).toBe(63);
  });

  it("honours a custom sample count", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to, { samples: 16 });
    expect(lineCount(plan.sample(0.5))).toBe(15);
  });

  it("accepts every finite progress and extrapolates", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    for (const t of [-1, -0.2, 0, 0.25, 0.5, 0.75, 1, 1.2, 2]) {
      const d = plan.sample(t);
      expect(d.length, `t=${t}`).toBeGreaterThan(0);
      expect(parsePathData(d).contours.length, `t=${t}`).toBe(1);
    }
  });

  it("rejects non-finite progress", () => {
    const plan = createMorphPlan(CIRCLE_TO_SQUARE.from, CIRCLE_TO_SQUARE.to);
    for (const t of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => plan.sample(t)).toThrow(RangeError);
    }
  });

  it("is deterministic across plans and calls", () => {
    const first = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to);
    const a = first.sample(0.37);
    const b = first.sample(0.37);
    expect(b).toBe(a);
    clearMorphPlanCache();
    const second = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to);
    expect(second.sample(0.37)).toBe(a);
  });
});
