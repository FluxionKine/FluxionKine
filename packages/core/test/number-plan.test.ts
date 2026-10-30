import { describe, expect, it } from "vitest";

import { MotionParameterError, NonFiniteProgressError } from "../src/internal/errors";
import { DEV } from "../src/internal/env";
import { createNumberPlan } from "../src/plans/number";

describe("createNumberPlan", () => {
  it("is exact at both endpoints", () => {
    const pairs: ReadonlyArray<readonly [number, number]> = [
      [0, 1],
      [0.1, 0.3],
      [-5, 12.5],
      [1e-9, 1e9],
      [3, 3],
    ];
    for (const [from, to] of pairs) {
      const plan = createNumberPlan(from, to);
      expect(plan.sample(0)).toBe(from);
      expect(plan.sample(1)).toBe(to);
    }
  });

  it("interpolates linearly in between", () => {
    expect(createNumberPlan(0, 100).sample(0.5)).toBe(50);
    expect(createNumberPlan(0, 100).sample(0.25)).toBe(25);
    expect(createNumberPlan(20, 80).sample(0.5)).toBe(50);
  });

  it("extrapolates outside [0, 1] without NaN or Infinity (ADR-002)", () => {
    const plan = createNumberPlan(0, 100);
    expect(plan.sample(1.08)).toBeCloseTo(108, 9);
    expect(plan.sample(-0.03)).toBeCloseTo(-3, 9);
    expect(plan.sample(2)).toBe(200);
    expect(Number.isFinite(plan.sample(1.5))).toBe(true);

    const descending = createNumberPlan(100, 0);
    expect(descending.sample(-0.05)).toBeCloseTo(105, 9);
  });

  it("returns the constant for any t when from === to", () => {
    const plan = createNumberPlan(0.1, 0.1);
    for (const t of [-2, -0.03, 0, 0.1, 0.5, 1, 1.08, 2]) {
      expect(plan.sample(t)).toBe(0.1);
    }
    // The literal form `from·(1-t) + to·t` would drift here.
    expect(createNumberPlan(100, 100).sample(0.1)).toBe(100);
    expect(createNumberPlan(0, 0).sample(1.08)).toBe(0);
  });

  it("rejects non-finite endpoints", () => {
    expect(() => createNumberPlan(Number.NaN, 1)).toThrow(MotionParameterError);
    expect(() => createNumberPlan(0, Number.POSITIVE_INFINITY)).toThrow(MotionParameterError);
  });

  it.skipIf(!DEV)("throws a typed error for non-finite progress in development builds", () => {
    const plan = createNumberPlan(0, 1);
    expect(() => plan.sample(Number.NaN)).toThrow(NonFiniteProgressError);
    expect(() => plan.sample(Number.POSITIVE_INFINITY)).toThrow(NonFiniteProgressError);
    expect(() => plan.sample(Number.NEGATIVE_INFINITY)).toThrow(NonFiniteProgressError);
  });
});
