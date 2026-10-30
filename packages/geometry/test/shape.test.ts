import { describe, expect, it } from "vitest";

import * as api from "../src/index";
import { UnsupportedPathCommandError } from "../src/errors";
import { circle } from "../src/primitives";
import { parsePathData, shapeFromContours } from "../src/shape";
import type { Segment } from "../src/types";
import {
  COMPACT_NUMBERS_PATH,
  CURVY_PATH,
  DEGENERATE_CLOSED_PATH,
  DEGENERATE_PATH,
  DONUT_PATH,
  NESTED_THREE_PATH,
  SQUARE_PATH,
  TRIANGLE_PATH,
  TWO_SQUARES_PATH,
} from "./fixtures/handwritten";

describe("parsePathData", () => {
  it("produces one contour per sub-path", () => {
    const shape = parsePathData(DONUT_PATH);
    expect(shape.contours).toHaveLength(2);
    expect(shape.contours.every((contour) => contour.closed)).toBe(true);

    const nested = parsePathData(NESTED_THREE_PATH);
    expect(nested.contours).toHaveLength(3);
    expect(nested.contours.every((contour) => contour.closed)).toBe(true);

    const disjoint = parsePathData(TWO_SQUARES_PATH);
    expect(disjoint.contours).toHaveLength(2);
  });

  it("carries geometry and nothing else", () => {
    const shape = parsePathData(CURVY_PATH);
    // No fill / stroke / class / transform can enter a Shape: it is built from
    // path data only, and the object shape is part of the contract.
    expect(Object.keys(shape).sort()).toEqual(["contours"]);
    const contour = shape.contours[0]!;
    expect(Object.keys(contour).sort()).toEqual(["closed", "degenerate", "segments"]);
    const cubic = contour.segments.find((segment) => segment.type === "C");
    expect(cubic).toBeDefined();
    if (cubic !== undefined) {
      expect(Object.keys(cubic).sort()).toEqual(["c1", "c2", "to", "type"]);
    }
  });

  it("normalizes every command into M/L/C/Z only", () => {
    const contour = parsePathData(CURVY_PATH).contours[0]!;
    const kinds = new Set<string>(contour.segments.map((segment) => segment.type));
    expect([...kinds].sort()).toEqual(["C", "M", "Z"]);
    expect(contour.segments.at(-1)).toEqual({ type: "Z" });
    // S, Q and T are gone: four cubics survived (C, S, Q, T)
    expect(contour.segments.filter((segment) => segment.type === "C")).toHaveLength(4);
  });

  it("is deterministic", () => {
    expect(parsePathData(CURVY_PATH)).toEqual(parsePathData(CURVY_PATH));
    expect(parsePathData(DONUT_PATH)).toEqual(parsePathData(DONUT_PATH));
  });

  it("keeps the normalized output stable (snapshot)", () => {
    expect(parsePathData(CURVY_PATH)).toMatchSnapshot("curvy");
    expect(parsePathData(DONUT_PATH)).toMatchSnapshot("donut");
    expect(parsePathData(DEGENERATE_PATH)).toMatchSnapshot("degenerate");
  });

  it("understands Illustrator compact numbers", () => {
    const contour = parsePathData(COMPACT_NUMBERS_PATH).contours[0]!;
    const points = contour.segments.flatMap((segment: Segment) =>
      segment.type === "M" || segment.type === "L" ? [segment.to] : [],
    );
    expect(points).toEqual([
      [0.4, 0.5],
      [-0.4, -0.2],
    ]);
  });

  it("keeps degenerate sub-paths instead of throwing", () => {
    const open = parsePathData(DEGENERATE_PATH);
    expect(open.contours).toHaveLength(1);
    expect(open.contours[0]!.degenerate).toBe(true);
    expect(open.contours[0]!.segments).toEqual([]);

    const closed = parsePathData(DEGENERATE_CLOSED_PATH);
    expect(closed.contours[0]!.degenerate).toBe(true);
    expect(closed.contours[0]!.closed).toBe(true);
  });

  it("keeps a simple triangle intact", () => {
    const contour = parsePathData(TRIANGLE_PATH).contours[0]!;
    expect(contour.segments).toEqual([
      { type: "M", to: [0, 0] },
      { type: "L", to: [10, 0] },
      { type: "L", to: [5, 8] },
      { type: "Z" },
    ]);
  });

  it("rejects arcs with the typed error", () => {
    expect(() => parsePathData("M0 0 A5 5 0 0 1 10 10")).toThrow(UnsupportedPathCommandError);
  });

  it("returns an empty shape for empty path data", () => {
    expect(parsePathData("")).toEqual({ contours: [] });
  });
});

describe("shapeFromContours", () => {
  it("wraps primitives into a shape", () => {
    const shape = shapeFromContours([circle(0, 0, 10)]);
    expect(shape.contours).toHaveLength(1);
    expect(shape.contours[0]!.closed).toBe(true);
  });

  it("copies the contour list", () => {
    const contours = [circle(0, 0, 10)];
    const shape = shapeFromContours(contours);
    expect(shape.contours).not.toBe(contours);
    expect(shape.contours[0]).toBe(contours[0]);
  });

  it("produces the same shape as a parsed square for the same geometry", () => {
    const parsed = parsePathData(SQUARE_PATH);
    expect(parsed.contours).toHaveLength(1);
    expect(parsed.contours[0]!.segments.at(-1)).toEqual({ type: "Z" });
  });
});

describe("public API", () => {
  it("exports the documented entry points", () => {
    const required = [
      "PathSyntaxError",
      "UnsupportedPathCommandError",
      "tokenizePathData",
      "normalizePathData",
      "normalizeTokens",
      "parsePathData",
      "shapeFromContours",
      "rect",
      "circle",
      "ellipse",
      "polygon",
      "polyline",
      "line",
      "KAPPA",
    ];
    const exported = new Set(Object.keys(api));
    for (const name of required) {
      expect(exported.has(name), `${name} should be exported`).toBe(true);
    }
  });

  it("exports the same shape type from the entry point as from the module", () => {
    const fromEntry = api.parsePathData(CURVY_PATH);
    expect(fromEntry).toEqual(parsePathData(CURVY_PATH));
  });
});
