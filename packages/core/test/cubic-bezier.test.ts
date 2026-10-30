import { describe, expect, it } from "vitest";

import { createCubicBezier } from "../src/easing/cubic-bezier";
import { NAMED_EASING_POINTS, resolveEasing } from "../src/easing/named";
import { MotionParameterError } from "../src/internal/errors";
import type { EasingFunction, NamedEasing } from "../src/types";

type Points = readonly [number, number, number, number];

/**
 * Independent reference: plain 200-step bisection on the parametric curve, no
 * Newton, no shared code with the implementation.
 */
function reference([x1, y1, x2, y2]: Points, t: number): number {
  const sampleX = (u: number): number => 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u ** 2 * x2 + u ** 3;
  const sampleY = (u: number): number => 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u ** 2 * y2 + u ** 3;
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 200; iteration += 1) {
    const middle = (low + high) / 2;
    if (sampleX(middle) < t) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return sampleY((low + high) / 2);
}

const NAMED: readonly NamedEasing[] = ["linear", "ease", "ease-in", "ease-out", "ease-in-out"];

/**
 * CSS reference values, computed with an independent bisection solver and
 * cross-checked against the published `bezier-easing` sample table
 * (e.g. ease(0.25) ≈ 0.4085, ease(0.5) ≈ 0.8024).
 */
const CSS_TABLE: Record<string, readonly number[]> = {
  linear: [0.1, 0.25, 0.5, 0.75, 0.9],
  ease: [0.094796305716, 0.408510591355, 0.802403387585, 0.960458978349, 0.994316477485],
  "ease-in": [0.017026609652, 0.093464650719, 0.315356812573, 0.621861869175, 0.839427845762],
  "ease-out": [0.160572154238, 0.378138130825, 0.684643187427, 0.906535349281, 0.982973390348],
  "ease-in-out": [0.019722453548, 0.129161931047, 0.5, 0.870838068953, 0.980277546452],
};

const TABLE_STEPS: readonly number[] = [0.1, 0.25, 0.5, 0.75, 0.9];

describe("createCubicBezier", () => {
  it("matches CSS reference values for every named easing", () => {
    for (const name of NAMED) {
      const easing = resolveEasing(name);
      const expected = CSS_TABLE[name];
      expect(expected).toBeDefined();
      for (let index = 0; index < TABLE_STEPS.length; index += 1) {
        const t = TABLE_STEPS[index];
        const target = expected?.[index];
        expect(t).toBeDefined();
        expect(target).toBeDefined();
        if (t === undefined || target === undefined) {
          continue;
        }
        expect(Math.abs(easing(t) - target)).toBeLessThan(1e-4);
      }
    }
  });

  it("matches an independent bisection reference on a dense grid", () => {
    const curves: Array<readonly [Points, EasingFunction]> = [
      ...NAMED.map((name): readonly [Points, EasingFunction] => [
        NAMED_EASING_POINTS[name],
        resolveEasing(name),
      ]),
      [[0.17, 0.67, 0.83, 0.67], createCubicBezier(0.17, 0.67, 0.83, 0.67)],
      [[0, 0.4, 0.2, 1], createCubicBezier(0, 0.4, 0.2, 1)],
    ];

    for (const [points, easing] of curves) {
      for (let step = 1; step < 100; step += 1) {
        const t = step / 100;
        expect(Math.abs(easing(t) - reference(points, t))).toBeLessThan(1e-4);
      }
    }
  });

  it("returns exact endpoints for every named easing", () => {
    for (const name of NAMED) {
      const easing = resolveEasing(name);
      expect(easing(0)).toBe(0);
      expect(easing(1)).toBe(1);
    }
  });

  it("is the identity for linear", () => {
    const linear = resolveEasing("linear");
    expect(linear(0.5)).toBe(0.5);
    for (const t of [0.001, 0.1, 0.33, 0.67, 0.99]) {
      // The solver's documented residual is 1e-6 (ADR-008 §2).
      expect(linear(t)).toBeCloseTo(t, 6);
    }
  });

  it("is symmetric for ease-in-out", () => {
    const easing = resolveEasing("ease-in-out");
    expect(easing(0.5)).toBeCloseTo(0.5, 9);
    for (const t of [0.1, 0.2, 0.3, 0.4]) {
      expect(easing(t) + easing(1 - t)).toBeCloseTo(1, 5);
    }
  });

  it("is monotonic", () => {
    for (const name of NAMED) {
      const easing = resolveEasing(name);
      let previous = 0;
      for (let step = 0; step <= 100; step += 1) {
        const next = easing(step / 100);
        expect(next).toBeGreaterThanOrEqual(previous);
        previous = next;
      }
    }
  });

  it("clamps progress outside [0, 1]", () => {
    const easing = resolveEasing("ease");
    expect(easing(-0.5)).toBe(0);
    expect(easing(1.5)).toBe(1);
  });

  it("rejects non-finite or out-of-range control points", () => {
    expect(() => createCubicBezier(-0.1, 0, 0.5, 1)).toThrow(MotionParameterError);
    expect(() => createCubicBezier(0, 0, 1.1, 1)).toThrow(MotionParameterError);
    expect(() => createCubicBezier(Number.NaN, 0, 0.5, 1)).toThrow(MotionParameterError);
    expect(() => createCubicBezier(0, Number.POSITIVE_INFINITY, 0.5, 1)).toThrow(
      MotionParameterError,
    );
  });

  it("rejects a non-finite progress value", () => {
    const easing = resolveEasing("ease");
    expect(() => easing(Number.NaN)).toThrow(MotionParameterError);
    expect(() => easing(Number.POSITIVE_INFINITY)).toThrow(MotionParameterError);
  });
});

describe("resolveEasing", () => {
  it("uses the CSS control points", () => {
    expect(NAMED_EASING_POINTS.linear).toEqual([0, 0, 1, 1]);
    expect(NAMED_EASING_POINTS.ease).toEqual([0.25, 0.1, 0.25, 1]);
    expect(NAMED_EASING_POINTS["ease-in"]).toEqual([0.42, 0, 1, 1]);
    expect(NAMED_EASING_POINTS["ease-out"]).toEqual([0, 0, 0.58, 1]);
    expect(NAMED_EASING_POINTS["ease-in-out"]).toEqual([0.42, 0, 0.58, 1]);
  });

  it("passes custom functions through untouched", () => {
    const custom: EasingFunction = (t) => t * t;
    expect(resolveEasing(custom)).toBe(custom);
  });

  it("rejects an unknown keyword", () => {
    expect(() => resolveEasing("bounce" as NamedEasing)).toThrow(MotionParameterError);
  });
});
