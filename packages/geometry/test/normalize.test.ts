import { describe, expect, it } from "vitest";

import { PathSyntaxError, UnsupportedPathCommandError } from "../src/errors";
import { normalizePathData } from "../src/path/normalize";
import type { Contour, Point, Segment } from "../src/types";

function contoursOf(d: string): Contour[] {
  return normalizePathData(d);
}

function only(d: string): Contour {
  const contours = contoursOf(d);
  expect(contours).toHaveLength(1);
  return contours[0]!;
}

function cubicAt(contour: Contour, index: number): { c1: Point; c2: Point; to: Point } {
  const segment: Segment | undefined = contour.segments[index];
  if (segment === undefined || segment.type !== "C") {
    throw new Error(`expected a cubic segment at index ${index}`);
  }
  return segment;
}

function captures(fn: () => void): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected the function to throw");
}

describe("normalizePathData: absolute and relative commands", () => {
  it("keeps absolute coordinates", () => {
    const contour = only("M10 20 L30 40");
    expect(contour.closed).toBe(false);
    expect(contour.degenerate).toBe(false);
    expect(contour.segments).toEqual([
      { type: "M", to: [10, 20] },
      { type: "L", to: [30, 40] },
    ]);
  });

  it("makes relative coordinates absolute", () => {
    const contour = only("m10 20 l5 5 l1 1");
    expect(contour.segments).toEqual([
      { type: "M", to: [10, 20] },
      { type: "L", to: [15, 25] },
      { type: "L", to: [16, 26] },
    ]);
  });

  it("treats a leading relative moveto as absolute", () => {
    expect(only("m10 20").segments).toEqual([]);
    expect(only("m10 20 L15 25").segments[0]).toEqual({ type: "M", to: [10, 20] });
  });

  it("rewrites H and V as L", () => {
    const contour = only("M0 0 H10 V20 h5 v5");
    expect(contour.segments).toEqual([
      { type: "M", to: [0, 0] },
      { type: "L", to: [10, 0] },
      { type: "L", to: [10, 20] },
      { type: "L", to: [15, 20] },
      { type: "L", to: [15, 25] },
    ]);
  });

  it("converts relative cubics", () => {
    const contour = only("M10 10 c1 2 3 4 5 6");
    expect(cubicAt(contour, 1)).toMatchObject({ c1: [11, 12], c2: [13, 14], to: [15, 16] });
  });
});

describe("normalizePathData: implicit command repetition", () => {
  it("turns extra moveto pairs into linetos", () => {
    expect(only("M0 0 10 10 20 20").segments).toEqual([
      { type: "M", to: [0, 0] },
      { type: "L", to: [10, 10] },
      { type: "L", to: [20, 20] },
    ]);
    expect(only("m0 0 10 10 20 20").segments).toEqual([
      { type: "M", to: [0, 0] },
      { type: "L", to: [10, 10] },
      { type: "L", to: [30, 30] },
    ]);
  });

  it("repeats other commands with their own arity", () => {
    const contour = only("M0 0 C1 1 2 2 3 3 4 4 5 5 6 6");
    expect(contour.segments).toHaveLength(3);
    expect(cubicAt(contour, 2)).toMatchObject({ c1: [4, 4], c2: [5, 5], to: [6, 6] });
    expect(only("M0 0 H10 20 30").segments).toHaveLength(4);
  });
});

describe("normalizePathData: smooth commands", () => {
  it("reflects the previous cubic control point for S", () => {
    const contour = only("M0 0 C0 1 1 2 2 2 S3 3 4 4");
    // reflection of (1, 2) about the current point (2, 2) is (3, 2)
    expect(cubicAt(contour, 2)).toMatchObject({ c1: [3, 2], c2: [3, 3], to: [4, 4] });
  });

  it("uses the current point for S when the previous segment is not a cubic", () => {
    const contour = only("M0 0 L1 1 S2 2 3 3");
    expect(cubicAt(contour, 2)).toMatchObject({ c1: [1, 1], c2: [2, 2], to: [3, 3] });
  });

  it("chains S reflections", () => {
    const contour = only("M0 0 C0 1 1 2 2 2 S3 3 4 4 S5 5 6 6");
    // second S c2 is (3, 3); reflection about (4, 4) is (5, 5)
    expect(cubicAt(contour, 3)).toMatchObject({ c1: [5, 5], c2: [5, 5], to: [6, 6] });
  });

  it("does not let S reflect an elevated quadratic", () => {
    const contour = only("M0 0 Q5 5 10 0 S20 10 20 0");
    // the quadratic's elevated cubic ends with c2 at (6.666, 1.666); an S after
    // a quadratic must use the current point (10, 0) instead.
    expect(cubicAt(contour, 2).c1).toEqual([10, 0]);
  });

  it("elevates Q exactly", () => {
    const contour = only("M0 0 Q10 0 10 10");
    const cubic = cubicAt(contour, 1);
    expect(cubic.c1[0]).toBeCloseTo(20 / 3, 12);
    expect(cubic.c1[1]).toBeCloseTo(0, 12);
    expect(cubic.c2[0]).toBeCloseTo(10, 12);
    expect(cubic.c2[1]).toBeCloseTo(10 / 3, 12);
    expect(cubic.to).toEqual([10, 10]);
  });

  it("reflects the previous quadratic control for T", () => {
    const contour = only("M0 0 Q10 0 10 10 T20 10");
    // reflected control is (10, 20); elevation from (10, 10) to (20, 10)
    const cubic = cubicAt(contour, 2);
    expect(cubic.c1[0]).toBeCloseTo(10, 12);
    expect(cubic.c1[1]).toBeCloseTo(50 / 3, 12);
    expect(cubic.c2[0]).toBeCloseTo(40 / 3, 12);
    expect(cubic.c2[1]).toBeCloseTo(50 / 3, 12);
    expect(cubic.to).toEqual([20, 10]);
  });

  it("uses the current point for T without a preceding quadratic", () => {
    const contour = only("M0 0 T10 10");
    const cubic = cubicAt(contour, 1);
    expect(cubic.c1[0]).toBeCloseTo(0, 12);
    expect(cubic.c1[1]).toBeCloseTo(0, 12);
    expect(cubic.c2[0]).toBeCloseTo(10 - 20 / 3, 12);
    expect(cubic.c2[1]).toBeCloseTo(10 - 20 / 3, 12);
  });

  it("chains T reflections", () => {
    const contour = only("M0 0 Q10 0 10 10 T20 10 T30 10");
    // third quadratic control reflects (10, 20) about (20, 10) -> (30, 0)
    const cubic = cubicAt(contour, 3);
    expect(cubic.c1[1]).toBeCloseTo(10 + (2 / 3) * (0 - 10), 12);
  });

  it("handles relative smooth commands", () => {
    const contour = only("m0 0 c0 1 1 2 2 2 s1 1 2 2");
    expect(cubicAt(contour, 2)).toMatchObject({ c1: [3, 2], c2: [3, 3], to: [4, 4] });
  });
});

describe("normalizePathData: closing and multiple sub-paths", () => {
  it("closes with Z and marks the contour closed", () => {
    const contour = only("M10 10 L20 20 Z");
    expect(contour.closed).toBe(true);
    expect(contour.segments).toEqual([
      { type: "M", to: [10, 10] },
      { type: "L", to: [20, 20] },
      { type: "Z" },
    ]);
  });

  it("rewinds the current point to the sub-path start after Z", () => {
    const contours = contoursOf("M10 10 L20 20 Z l5 0");
    expect(contours).toHaveLength(2);
    expect(contours[1]!.segments).toEqual([
      { type: "M", to: [10, 10] },
      { type: "L", to: [15, 10] },
    ]);
    expect(contours[1]!.closed).toBe(false);
  });

  it("splits sub-paths on every moveto", () => {
    const contours = contoursOf("M0 0 L1 0 Z M5 5 L6 5 Z");
    expect(contours).toHaveLength(2);
    expect(contours[0]!.closed).toBe(true);
    expect(contours[1]!.closed).toBe(true);
  });

  it("ignores a redundant closepath", () => {
    const contours = contoursOf("M0 0 L1 1 Z Z");
    expect(contours).toHaveLength(1);
    expect(contours[0]!.segments.filter((segment) => segment.type === "Z")).toHaveLength(1);
  });
});

describe("normalizePathData: degenerate sub-paths", () => {
  it("keeps a lone moveto as an empty, flagged contour", () => {
    const contour = only("M35.9,32.5");
    expect(contour.degenerate).toBe(true);
    expect(contour.segments).toEqual([]);
    expect(contour.closed).toBe(false);
  });

  it("flags a lone moveto closed by Z", () => {
    const contour = only("M35.9 32.5 Z");
    expect(contour.degenerate).toBe(true);
    expect(contour.segments).toEqual([]);
    expect(contour.closed).toBe(true);
  });

  it("keeps every degenerate sub-path", () => {
    const contours = contoursOf("M1 1 M2 2 M3 3");
    expect(contours).toHaveLength(3);
    expect(contours.every((contour) => contour.degenerate)).toBe(true);
  });

  it("does not throw on a path with four lone movetos (corpus case)", () => {
    // The corpus has four icon files whose whole path is a single moveto; the
    // same pattern is reproduced here by hand instead of reading the corpus.
    const contours = contoursOf("M1 1 Z M2 2 M3 3 L4 4 Z M35.9,32.5 M5 5 M6 6 L7 7");
    expect(contours).toHaveLength(6);
    expect(contours.map((contour) => contour.degenerate)).toEqual([
      true,
      true,
      false,
      true,
      true,
      false,
    ]);
    expect(contours.filter((contour) => contour.degenerate)).toHaveLength(4);
  });

  it("does not flag sub-paths that carry a zero-length line", () => {
    const contour = only("M5 5 L5 5");
    expect(contour.degenerate).toBe(false);
    expect(contour.segments).toHaveLength(2);
  });
});

describe("normalizePathData: errors", () => {
  it("rejects path data that does not start with a moveto", () => {
    const error = captures(() => normalizePathData("L0 0"));
    expect(error).toBeInstanceOf(PathSyntaxError);
    expect((error as PathSyntaxError).position).toBe(0);
  });

  it("rejects a command with missing arguments", () => {
    expect(captures(() => normalizePathData("M0 0 L10"))).toBeInstanceOf(PathSyntaxError);
    expect(captures(() => normalizePathData("M0 0 C1 1 2 2 3"))).toBeInstanceOf(PathSyntaxError);
    expect(captures(() => normalizePathData("M"))).toBeInstanceOf(PathSyntaxError);
  });

  it("rejects numbers after a closepath", () => {
    const error = captures(() => normalizePathData("M0 0 L1 1 Z 1 1"));
    expect(error).toBeInstanceOf(PathSyntaxError);
    expect((error as PathSyntaxError).position).toBe(12);
  });

  it("propagates the arc error from the lexer", () => {
    expect(captures(() => normalizePathData("M0 0 A1 1 0 0 0 2 2"))).toBeInstanceOf(UnsupportedPathCommandError);
  });

  it("accepts empty path data", () => {
    expect(normalizePathData("")).toEqual([]);
  });
});
