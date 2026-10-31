import { describe, expect, it } from "vitest";

import type { MotionPlan, Transform2D } from "../src/types";
import { createNumberPlan } from "../src/plans/number";
import { sampleInto } from "../src/plans/sample-into";
import { createTransformPlan } from "../src/plans/transform";

const FROM: Transform2D = { x: 0, y: 0, rotate: 0, scale: 1 };
const TO: Transform2D = { x: 10, y: -20, rotate: 90, scale: 2 };

describe("sampleInto", () => {
  it("uses the plan's sampleInto and returns the caller's object (identity)", () => {
    const plan = createTransformPlan(FROM, TO);
    const out: Transform2D = { x: 0, y: 0, rotate: 0, scale: 0 };

    const returned = sampleInto(plan, 0.5, out);

    expect(returned).toBe(out);
    expect(out).toEqual(plan.sample(0.5));
  });

  it("matches sample(t) for every t it is given", () => {
    const plan = createTransformPlan(FROM, TO);
    const out: Transform2D = { x: 0, y: 0, rotate: 0, scale: 0 };

    for (const t of [-1, -0.25, 0, 0.25, 0.5, 1, 1.75]) {
      sampleInto(plan, t, out);
      expect(out).toEqual(plan.sample(t));
      expect(out.scale).toBeGreaterThanOrEqual(0);
    }
  });

  it("falls back to sample for a plan without sampleInto", () => {
    const plan = createNumberPlan(0, 10);
    const out = -1;

    expect(sampleInto(plan, 0.5, out)).toBe(5);
    expect(out).toBe(-1);
  });

  it("falls back for an object plan without sampleInto, leaving out untouched", () => {
    const plan: MotionPlan<{ a: number }> = { sample: (t: number) => ({ a: t }) };
    const out = { a: -1 };

    const returned = sampleInto(plan, 0.25, out);

    expect(returned).toEqual({ a: 0.25 });
    expect(returned).not.toBe(out);
    expect(out.a).toBe(-1);
  });
});
