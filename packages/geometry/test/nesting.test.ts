import { describe, expect, it } from "vitest";

import { signedArea } from "../src/measure/area";
import { classifyContours, pointInPolygon } from "../src/measure/nesting";
import { circle } from "../src/primitives";
import { parsePathData, shapeFromContours } from "../src/shape";
import type { Shape } from "../src/types";
import {
  DEGENERATE_PATH,
  DONUT_PATH,
  NESTED_THREE_PATH,
  REVERSED_CIRCLE_5,
  SQUARE_PATH,
  TWO_SQUARES_PATH,
} from "./fixtures/handwritten";

const SQUARE_POLYGON = Float64Array.from([0, 0, 10, 0, 10, 10, 0, 10]);

describe("pointInPolygon", () => {
  it("separates inside from outside", () => {
    expect(pointInPolygon(5, 5, SQUARE_POLYGON)).toBe(true);
    expect(pointInPolygon(-1, 5, SQUARE_POLYGON)).toBe(false);
    expect(pointInPolygon(11, 5, SQUARE_POLYGON)).toBe(false);
    expect(pointInPolygon(5, 11, SQUARE_POLYGON)).toBe(false);
  });

  it("handles a hole-free polygon without an index error at the seam", () => {
    expect(pointInPolygon(9.999, 9.999, SQUARE_POLYGON)).toBe(true);
    expect(pointInPolygon(0.001, 0.001, SQUARE_POLYGON)).toBe(true);
  });

  it("returns false below three points", () => {
    expect(pointInPolygon(0, 0, Float64Array.from([0, 0, 1, 1]))).toBe(false);
  });
});

describe("classifyContours: donut", () => {
  it("recognizes one outer contour and one hole", () => {
    const results = classifyContours(parsePathData(DONUT_PATH));
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ depth: 0, isHole: false, ambiguous: false, signedArea: 400 });
    expect(results[1]).toMatchObject({ depth: 1, isHole: true, ambiguous: false, signedArea: -100 });
  });

  it("works with a circular hole drawn by hand", () => {
    const outer = circle(0, 0, 10);
    const hole = parsePathData(REVERSED_CIRCLE_5).contours[0]!;
    const shape: Shape = shapeFromContours([outer, hole]);
    const results = classifyContours(shape);
    expect(results[0]).toMatchObject({ depth: 0, isHole: false, ambiguous: false });
    expect(results[1]).toMatchObject({ depth: 1, isHole: true, ambiguous: false });
    expect(results[0]!.signedArea).toBeGreaterThan(0);
    expect(results[1]!.signedArea).toBeLessThan(0);
  });

  it("is stable when the sample count changes", () => {
    const shape = parsePathData(DONUT_PATH);
    expect(classifyContours(shape, { samples: 16 })).toEqual(classifyContours(shape, { samples: 128 }));
  });
});

describe("classifyContours: nesting depth", () => {
  it("classifies outer, hole and island", () => {
    const results = classifyContours(parsePathData(NESTED_THREE_PATH));
    expect(results.map((result) => result.depth)).toEqual([0, 1, 2]);
    expect(results.map((result) => result.isHole)).toEqual([false, true, false]);
    expect(results.every((result) => !result.ambiguous)).toBe(true);
  });

  it("classifies four alternating levels", () => {
    const path =
      "M0 0 H100 V100 H0 Z " +
      "M10 10 V90 H90 V10 Z " +
      "M20 20 H80 V80 H20 Z " +
      "M30 30 V70 H70 V30 Z";
    const results = classifyContours(parsePathData(path));
    expect(results.map((result) => result.depth)).toEqual([0, 1, 2, 3]);
    expect(results.map((result) => result.isHole)).toEqual([false, true, false, true]);
    expect(results.every((result) => !result.ambiguous)).toBe(true);
  });

  it("treats disjoint contours as outer contours", () => {
    const results = classifyContours(parsePathData(TWO_SQUARES_PATH));
    expect(results.map((result) => result.depth)).toEqual([0, 0]);
    expect(results.every((result) => !result.isHole)).toBe(true);
    expect(results.every((result) => !result.ambiguous)).toBe(true);
  });

  it("reports a lone contour as an outer contour", () => {
    expect(classifyContours(parsePathData(SQUARE_PATH))).toEqual([
      { depth: 0, isHole: false, ambiguous: false, signedArea: 10000 },
    ]);
  });
});

describe("classifyContours: cross-checks", () => {
  it("flags a disagreement between depth and winding", () => {
    // The inner square is wound the same way as the outer one: depth says
    // "hole", the winding sign says "outer contour".
    const results = classifyContours(parsePathData("M0 0 H100 V100 H0 Z M20 20 H80 V80 H20 Z"));
    expect(results[1]).toMatchObject({ depth: 1, isHole: true, ambiguous: true });
    expect(results[1]!.signedArea).toBeGreaterThan(0);
  });

  it("does not crash on a degenerate contour", () => {
    const shape = parsePathData(DEGENERATE_PATH);
    expect(classifyContours(shape)).toEqual([
      { depth: 0, isHole: false, ambiguous: false, signedArea: 0 },
    ]);

    const mixed = shapeFromContours([...parsePathData(DONUT_PATH).contours, ...shape.contours]);
    const results = classifyContours(mixed);
    expect(results).toHaveLength(3);
    expect(results[2]).toMatchObject({ depth: 0, isHole: false, ambiguous: false, signedArea: 0 });
  });

  it("reports the same signed area as the area measurement", () => {
    const shape = parsePathData(NESTED_THREE_PATH);
    const results = classifyContours(shape);
    for (let i = 0; i < results.length; i += 1) {
      expect(results[i]!.signedArea).toBe(signedArea(shape.contours[i]!));
    }
    expect(results.map((result) => result.signedArea)).toEqual([10000, -3600, 900]);
  });
});
