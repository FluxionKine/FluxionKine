import { describe, expect, it } from "vitest";

import { perimeter } from "../src/measure/perimeter";
import { resampleShape } from "../src/sample/resample";
import { parsePathData } from "../src/shape";
import type { Shape } from "../src/types";
import { ALL_FIXTURE_PAIRS, type FixturePair } from "./fixtures/pairs";
import { DONUT_PATH } from "./fixtures/handwritten";

function parseBoth(pair: FixturePair): { from: Shape; to: Shape } {
  return { from: parsePathData(pair.from), to: parsePathData(pair.to) };
}

describe("hand-written fixture catalogue (M2-12)", () => {
  it("covers every case the task card lists", () => {
    const names = ALL_FIXTURE_PAIRS.map((pair) => pair.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(
      expect.arrayContaining([
        "circle-to-square",
        "triangle-to-star",
        "donut-to-donut",
        "multi-to-multi",
        "multi-to-fewer",
        "degenerate",
      ]),
    );
  });

  it("parses with the expected contour counts", () => {
    for (const pair of ALL_FIXTURE_PAIRS) {
      const { from, to } = parseBoth(pair);
      expect(from.contours.length, pair.name).toBe(pair.fromContours);
      expect(to.contours.length, pair.name).toBe(pair.toContours);
    }
  });

  it("samples without NaN", () => {
    for (const pair of ALL_FIXTURE_PAIRS) {
      const { from, to } = parseBoth(pair);
      for (const sample of [...resampleShape(from), ...resampleShape(to)]) {
        expect(sample.points.some((value) => Number.isNaN(value)), pair.name).toBe(false);
      }
    }
  });

  it("has real geometry on both sides of every pair", () => {
    for (const pair of ALL_FIXTURE_PAIRS) {
      const { from, to } = parseBoth(pair);
      const fromLength = from.contours.reduce((sum, contour) => sum + perimeter(contour), 0);
      const toLength = to.contours.reduce((sum, contour) => sum + perimeter(contour), 0);
      expect(fromLength, pair.name).toBeGreaterThan(0);
      expect(toLength, pair.name).toBeGreaterThan(0);
    }
  });

  it("keeps the degenerate fixture degenerate on one side only", () => {
    const pair = ALL_FIXTURE_PAIRS.find((entry) => entry.name === "degenerate");
    expect(pair).toBeDefined();
    const { from, to } = parseBoth(pair!);
    expect(from.contours.filter((contour) => contour.degenerate)).toHaveLength(1);
    expect(to.contours.filter((contour) => contour.degenerate)).toHaveLength(0);
  });

  it("is independent of the earlier donut fixture", () => {
    // Both fixtures exist on purpose: `DONUT_PATH` is the parsing/measurement
    // fixture, `DONUT_PAIR` the morph pair.
    expect(parsePathData(DONUT_PATH).contours).toHaveLength(2);
  });
});
