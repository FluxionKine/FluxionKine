import { describe, expect, it } from "vitest";

import { MotionParameterError } from "../src/internal/errors";
import { createColorPlan, parseColor } from "../src/plans/color";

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
      "transparent",
      "notacolor",
      "rebeccapurplee",
      "hwb(0 0% 0%)",
      "lab(50% 0 0)",
      "color(display-p3 1 0 0)",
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
      "hsl(0 100 50)",
      "hsl(0 100% 50% 0.5px)",
      "oklch(0.7 0.1)",
      "oklab(0.7 0.1 turn)",
    ];
    for (const input of rejected) {
      expect(() => createColorPlan(input, "#000"), input).toThrow(MotionParameterError);
      expect(() => createColorPlan("#000", input), input).toThrow(MotionParameterError);
    }
  });
});

/** All 148 CSS named colours, for the completeness test. */
const NAMED_COLOURS = [
  "aliceblue", "antiquewhite", "aqua", "aquamarine", "azure", "beige", "bisque", "black",
  "blanchedalmond", "blue", "blueviolet", "brown", "burlywood", "cadetblue", "chartreuse",
  "chocolate", "coral", "cornflowerblue", "cornsilk", "crimson", "cyan", "darkblue", "darkcyan",
  "darkgoldenrod", "darkgray", "darkgreen", "darkgrey", "darkkhaki", "darkmagenta",
  "darkolivegreen", "darkorange", "darkorchid", "darkred", "darksalmon", "darkseagreen",
  "darkslateblue", "darkslategray", "darkslategrey", "darkturquoise", "darkviolet", "deeppink",
  "deepskyblue", "dimgray", "dimgrey", "dodgerblue", "firebrick", "floralwhite", "forestgreen",
  "fuchsia", "gainsboro", "ghostwhite", "gold", "goldenrod", "gray", "green", "greenyellow",
  "grey", "honeydew", "hotpink", "indianred", "indigo", "ivory", "khaki", "lavender",
  "lavenderblush", "lawngreen", "lemonchiffon", "lightblue", "lightcoral", "lightcyan",
  "lightgoldenrodyellow", "lightgray", "lightgreen", "lightgrey", "lightpink", "lightsalmon",
  "lightseagreen", "lightskyblue", "lightslategray", "lightslategrey", "lightsteelblue",
  "lightyellow", "lime", "limegreen", "linen", "magenta", "maroon", "mediumaquamarine",
  "mediumblue", "mediumorchid", "mediumpurple", "mediumseagreen", "mediumslateblue",
  "mediumspringgreen", "mediumturquoise", "mediumvioletred", "midnightblue", "mintcream",
  "mistyrose", "moccasin", "navajowhite", "navy", "oldlace", "olive", "olivedrab", "orange",
  "orangered", "orchid", "palegoldenrod", "palegreen", "paleturquoise", "palevioletred",
  "papayawhip", "peachpuff", "peru", "pink", "plum", "powderblue", "purple", "rebeccapurple",
  "red", "rosybrown", "royalblue", "saddlebrown", "salmon", "sandybrown", "seagreen", "seashell",
  "sienna", "silver", "skyblue", "slateblue", "slategray", "slategrey", "snow", "springgreen",
  "steelblue", "tan", "teal", "thistle", "tomato", "turquoise", "violet", "wheat", "white",
  "whitesmoke", "yellow", "yellowgreen",
];

describe("named colours", () => {
  it("parses all 148 CSS named colours", () => {
    expect(NAMED_COLOURS).toHaveLength(148);
    for (const name of NAMED_COLOURS) {
      expect(() => parseColor(name), name).not.toThrow();
    }
  });

  it("resolves known names to their CSS values", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["aliceblue", "rgba(240, 248, 255, 1)"],
      ["rebeccapurple", "rgba(102, 51, 153, 1)"],
      ["tomato", "rgba(255, 99, 71, 1)"],
      ["darkslategray", "rgba(47, 79, 79, 1)"],
      ["black", "rgba(0, 0, 0, 1)"],
      ["white", "rgba(255, 255, 255, 1)"],
    ];
    for (const [name, canonical] of cases) {
      expect(createColorPlan(name, name).sample(0), name).toBe(canonical);
    }
  });

  it("is case-insensitive", () => {
    expect(createColorPlan("RebeccaPurple", "REBECCAPURPLE").sample(0.5)).toBe(
      "rgba(102, 51, 153, 1)",
    );
  });

  it("interpolates named and hex colours together", () => {
    expect(createColorPlan("red", "#0000ff").sample(0.5)).toBe("rgba(128, 0, 128, 1)");
    expect(createColorPlan("white", "black").sample(0.25)).toBe("rgba(191, 191, 191, 1)");
  });
});

describe("hsl()", () => {
  it("converts the primaries and greys", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["hsl(0, 100%, 50%)", "rgba(255, 0, 0, 1)"],
      ["hsl(120 100% 50%)", "rgba(0, 255, 0, 1)"],
      ["hsl(240, 100%, 50%)", "rgba(0, 0, 255, 1)"],
      ["hsl(60, 100%, 50%)", "rgba(255, 255, 0, 1)"],
      ["hsl(0, 0%, 50%)", "rgba(128, 128, 128, 1)"],
      ["hsl(0, 0%, 100%)", "rgba(255, 255, 255, 1)"],
    ];
    for (const [input, canonical] of cases) {
      expect(createColorPlan(input, input).sample(0), input).toBe(canonical);
    }
  });

  it("accepts deg, rad, grad and turn hues", () => {
    const inputs = [
      "hsl(180, 100%, 50%)",
      "hsl(180deg 100% 50%)",
      "hsl(0.5turn 100% 50%)",
      "hsl(200grad 100% 50%)",
      "hsl(3.141592653589793rad 100% 50%)",
    ];
    for (const input of inputs) {
      expect(createColorPlan(input, input).sample(0), input).toBe("rgba(0, 255, 255, 1)");
    }
  });

  it("parses alpha as a number or a percentage", () => {
    expect(createColorPlan("hsl(0 100% 50% / 0.5)", "hsl(0 100% 50%)").sample(0)).toBe(
      "rgba(255, 0, 0, 0.5)",
    );
    expect(createColorPlan("hsla(0, 100%, 50%, 50%)", "red").sample(0)).toBe(
      "rgba(255, 0, 0, 0.5)",
    );
  });
});

describe("oklch() and oklab()", () => {
  it("converts oklch(0.7 0.1 150) to the CSS Color 4 reference", () => {
    const value = readSample(createColorPlan("oklch(0.7 0.1 150)", "oklch(0.7 0.1 150)").sample(0));
    // Reference: standard OKLab -> linear sRGB -> gamma sRGB = (111, 176, 125).
    expect(Math.abs(value.r - 111)).toBeLessThanOrEqual(1);
    expect(Math.abs(value.g - 176)).toBeLessThanOrEqual(1);
    expect(Math.abs(value.b - 125)).toBeLessThanOrEqual(1);
    expect(value.a).toBe(1);
  });

  it("treats oklab() with the equivalent a/b as the same colour", () => {
    const polar = readSample(createColorPlan("oklch(0.7 0.1 150)", "red").sample(0));
    const cartesian = readSample(
      createColorPlan("oklab(0.7 -0.08660254037844387 0.05)", "red").sample(0),
    );
    expect(Math.abs(cartesian.r - polar.r)).toBeLessThanOrEqual(1);
    expect(Math.abs(cartesian.g - polar.g)).toBeLessThanOrEqual(1);
    expect(Math.abs(cartesian.b - polar.b)).toBeLessThanOrEqual(1);
  });

  it("accepts percentages and alpha", () => {
    const value = readSample(createColorPlan("oklch(70% 0.1 150 / 50%)", "red").sample(0));
    expect(Math.abs(value.r - 111)).toBeLessThanOrEqual(1);
    expect(value.a).toBe(0.5);
  });

  it("clamps out-of-gamut results instead of throwing", () => {
    const value = readSample(createColorPlan("oklch(0.7 0.35 20)", "red").sample(0));
    expect(value.r).toBe(255);
    expect(value.g).toBe(0);
    expect(value.b).toBeGreaterThanOrEqual(0);
    expect(value.b).toBeLessThanOrEqual(255);
  });

  it("interpolates colour spaces in gamma-encoded sRGB", () => {
    const plan = createColorPlan("oklch(0.7 0.1 150)", "#000");
    const start = readSample(plan.sample(0));
    expect(Math.abs(start.r - 111)).toBeLessThanOrEqual(1);
    expect(plan.sample(1)).toBe("rgba(0, 0, 0, 1)");
  });
});
