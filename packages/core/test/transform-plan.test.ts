import { describe, expect, it } from "vitest";

import type { Transform2D } from "../src/types";
import { createTransformPlan, toCssTransform } from "../src/plans/transform";

const FROM: Transform2D = { x: 0, y: 0, rotate: 0, scale: 1 };
const TO: Transform2D = { x: 10, y: -20, rotate: 90, scale: 2 };

describe("createTransformPlan", () => {
  it("is exact at both endpoints", () => {
    const plan = createTransformPlan(FROM, TO);
    expect(plan.sample(0)).toEqual(FROM);
    expect(plan.sample(1)).toEqual(TO);
  });

  it("interpolates each component linearly", () => {
    const plan = createTransformPlan(FROM, TO);
    expect(plan.sample(0.5)).toEqual({ x: 5, y: -10, rotate: 45, scale: 1.5 });
    expect(plan.sample(0.25)).toEqual({ x: 2.5, y: -5, rotate: 22.5, scale: 1.25 });
  });

  it("extrapolates for any finite t (ADR-002)", () => {
    const plan = createTransformPlan(FROM, TO);
    expect(plan.sample(1.5)).toEqual({ x: 15, y: -30, rotate: 135, scale: 2.5 });
    expect(plan.sample(-0.5)).toEqual({ x: -5, y: 10, rotate: -45, scale: 0.5 });

    for (const t of [-3, -0.1, 0.3, 1, 2.7]) {
      const value = plan.sample(t);
      for (const component of [value.x, value.y, value.rotate, value.scale]) {
        expect(Number.isFinite(component)).toBe(true);
      }
    }
  });

  it("clamps scale to >= 0 on output", () => {
    const shrink = createTransformPlan({ ...FROM, scale: 1 }, { ...TO, scale: -1 });
    expect(shrink.sample(0.5).scale).toBe(0);
    expect(shrink.sample(0.75).scale).toBe(0);
    expect(shrink.sample(1).scale).toBe(0);
    expect(shrink.sample(0).scale).toBe(1);

    // A negative input scale is clamped too.
    expect(createTransformPlan({ ...FROM, scale: -2 }, FROM).sample(0).scale).toBe(0);
  });

  it("interpolates rotation linearly, with no shortest-path adjustment", () => {
    const plan = createTransformPlan({ ...FROM, rotate: 350 }, { ...TO, rotate: 10 });
    // Linear: 350 + (10 - 350) * 0.5 = 180. Shortest path would give 0 or 360.
    expect(plan.sample(0.5).rotate).toBe(180);
    expect(plan.sample(0.25).rotate).toBe(265);
  });
});

describe("toCssTransform", () => {
  it("uses the fixed translate/rotate/scale format", () => {
    expect(toCssTransform({ x: 10, y: 20, rotate: 45, scale: 1.5 })).toBe(
      "translate(10px, 20px) rotate(45deg) scale(1.5)",
    );
    expect(toCssTransform({ x: 0, y: 0, rotate: 0, scale: 1 })).toBe(
      "translate(0px, 0px) rotate(0deg) scale(1)",
    );
    expect(toCssTransform({ x: -12.5, y: 3, rotate: -90, scale: 0 })).toBe(
      "translate(-12.5px, 3px) rotate(-90deg) scale(0)",
    );
  });

  it("serializes a sampled plan deterministically", () => {
    const plan = createTransformPlan(FROM, TO);
    expect(toCssTransform(plan.sample(0.5))).toBe(
      "translate(5px, -10px) rotate(45deg) scale(1.5)",
    );
  });

  it("sampleInto fills and returns the caller's object", () => {
    const plan = createTransformPlan(FROM, TO);
    const out: Transform2D = { x: 0, y: 0, rotate: 0, scale: 0 };

    const returned = plan.sampleInto?.(0.5, out);

    expect(returned).toBe(out);
    expect(out).toEqual(plan.sample(0.5));
  });

  it("sampleInto reuses the same object across calls", () => {
    const plan = createTransformPlan(FROM, TO);
    const out: Transform2D = { x: 0, y: 0, rotate: 0, scale: 0 };

    const first = plan.sampleInto?.(0.1, out);
    const second = plan.sampleInto?.(0.9, out);

    expect(first).toBe(out);
    expect(second).toBe(out);
    expect(out).toEqual(plan.sample(0.9));
  });
});
