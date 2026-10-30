import { describe, expect, it } from "vitest";

import { MotionParameterError } from "../src/internal/errors";
import { createColorPlan } from "../src/plans/color";

function readSample(output: string): { r: number; g: number; b: number; a: number } {
  const match = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(output);
  if (match === null) {
    throw new Error(`Unexpected color output: ${output}`);
  }
  return {
    r: Number(match[1] ?? NaN),
    g: Number(match[2] ?? NaN),
    b: Number(match[3] ?? NaN),
    a: Number(match[4] ?? NaN),
  };
}

describe("createColorPlan", () => {
  it("parses every accepted form into the same color", () => {
    const forms = [
      "#336699",
      "#336699ff",
      "#369",
      "#369f",
      "#336699FF",
      "rgb(51, 102, 153)",
      "rgb(51 102 153)",
      "rgb(51,102,153)",
      "rgba(51, 102, 153, 1)",
      "rgba(51 102 153 / 1)",
    ];
    for (const form of forms) {
      const plan = createColorPlan(form, form);
      expect(plan.sample(0), form).toBe("rgba(51, 102, 153, 1)");
      expect(plan.sample(1), form).toBe("rgba(51, 102, 153, 1)");
    }
  });

  it("expands 4-digit hex alpha", () => {
    // 0x88 = 136 -> 136 / 255 = 0.533333... -> 0.533 at three decimals.
    expect(createColorPlan("#3698", "#3698").sample(0)).toBe("rgba(51, 102, 153, 0.533)");
  });

  it("parses rgba alpha and preserves it at the endpoints", () => {
    const plan = createColorPlan("rgba(12, 34, 56, 0.7)", "rgba(200, 210, 220, 0.2)");
    expect(plan.sample(0)).toBe("rgba(12, 34, 56, 0.7)");
    expect(plan.sample(1)).toBe("rgba(200, 210, 220, 0.2)");
  });

  it("is exact at both endpoints", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["#000", "rgba(0, 0, 0, 1)"],
      ["#fff", "rgba(255, 255, 255, 1)"],
      ["#336699", "rgba(51, 102, 153, 1)"],
      ["#0f08", "rgba(0, 255, 0, 0.533)"],
      ["rgba(10, 20, 30, 0.4)", "rgba(10, 20, 30, 0.4)"],
    ];
    for (const [input, canonical] of cases) {
      expect(createColorPlan(input, input).sample(0), input).toBe(canonical);
      expect(createColorPlan(input, input).sample(1), input).toBe(canonical);
    }
  });

  it("interpolates black to white at 0.5 to the pinned value", () => {
    const plan = createColorPlan("#000", "#fff");
    expect(plan.sample(0.5)).toBe("rgba(128, 128, 128, 1)");
  });

  it("interpolates alpha together with the channels", () => {
    const plan = createColorPlan("#00000000", "#ffffffff");
    expect(plan.sample(0.5)).toBe("rgba(128, 128, 128, 0.5)");
    expect(plan.sample(0.25)).toBe("rgba(64, 64, 64, 0.25)");
  });

  it("extrapolates out-of-range progress before clamping (ADR-002)", () => {
    const plan = createColorPlan("#000", "#fff");

    const above = readSample(plan.sample(1.08));
    expect(above.r).toBe(255);
    expect(above.a).toBe(1);

    const below = readSample(plan.sample(-0.03));
    expect(below.r).toBe(0);
    expect(below.a).toBe(1);

    expect(readSample(plan.sample(2)).r).toBe(255);
    expect(readSample(plan.sample(-1)).r).toBe(0);
  });

  it("clamps out-of-range input channels like CSS does", () => {
    // CSS Color 4: out-of-range numbers are legal and clamped to the valid range.
    const plan = createColorPlan("rgb(-10, 300, 128)", "rgba(0, 0, 0, 2)");
    expect(plan.sample(0)).toBe("rgba(0, 255, 128, 1)");
    expect(plan.sample(1)).toBe("rgba(0, 0, 0, 1)");
  });

  it("never produces NaN or out-of-range values for finite progress", () => {
    const plans = [
      createColorPlan("#000", "#fff"),
      createColorPlan("rgba(0, 0, 0, 0.2)", "rgba(255, 128, 10, 0.9)"),
      createColorPlan("#123456", "#abcdef"),
    ];
    for (const plan of plans) {
      for (let step = -20; step <= 30; step += 1) {
        const value = readSample(plan.sample(step / 10));
        for (const channel of [value.r, value.g, value.b]) {
          expect(Number.isNaN(channel)).toBe(false);
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
          expect(Number.isInteger(channel)).toBe(true);
        }
        expect(Number.isNaN(value.a)).toBe(false);
        expect(value.a).toBeGreaterThanOrEqual(0);
        expect(value.a).toBeLessThanOrEqual(1);
      }
    }
  });

  it("is deterministic", () => {
    const first = createColorPlan("#102030", "#f0e0d0");
    const second = createColorPlan("#102030", "#f0e0d0");
    for (const t of [-0.5, 0, 0.1, 0.5, 0.9, 1, 1.5]) {
      expect(second.sample(t)).toBe(first.sample(t));
    }
  });

  it("rejects unsupported or malformed colors with a typed error", () => {
    const rejected = [
      "red",
      "transparent",
      "hsl(0, 100%, 50%)",
      "oklch(0.5 0.1 200)",
      "",
      "#ff",
      "#fffff",
      "#gggggg",
      "#3366990",
      "rgb(1, 2)",
      "rgb(1, 2, 3, 4, 5)",
      "rgb(1, 2, x)",
      "rgb(1, 2, 3",
      "rgb(1, 2, 3%)",
      "rgb(1, 2, NaN)",
      "rgb(1, 2, 3,)",
    ];
    for (const input of rejected) {
      expect(() => createColorPlan(input, "#000"), input).toThrow(MotionParameterError);
      expect(() => createColorPlan("#000", input), input).toThrow(MotionParameterError);
    }
  });
});
