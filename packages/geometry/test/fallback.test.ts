import { describe, expect, it } from "vitest";

import { alignContours } from "../src/align/align";
import { collapseSurplus, collapseToPoint } from "../src/align/fallback";
import { matchContours } from "../src/match/match";
import { resampleContour, resampleShape } from "../src/sample/resample";
import { parsePathData } from "../src/shape";
import type { Contour, SampledContour, Shape } from "../src/types";
import {
  ALL_FIXTURE_PAIRS,
  CIRCLE_TO_SQUARE,
  DEGENERATE_PAIR,
  MULTI_TO_FEWER,
  MULTI_TO_MULTI,
} from "./fixtures/pairs";

function contoursAt(shape: Shape, indices: readonly number[]): Contour[] {
  return indices.flatMap((index) => {
    const contour = shape.contours[index];
    return contour === undefined ? [] : [contour];
  });
}

describe("collapseToPoint", () => {
  it("emits n identical points and a closed, zero-length ring", () => {
    const collapsed = collapseToPoint([3, 4], 8);
    expect(collapsed.degenerate).toBe(true);
    expect(collapsed.points).toHaveLength(16);
    expect(collapsed.arcLength).toBe(0);
    expect(collapsed.signedArea).toBe(0);
    for (let i = 0; i < 8; i += 1) {
      expect(collapsed.points[i * 2]).toBe(3);
      expect(collapsed.points[i * 2 + 1]).toBe(4);
    }
  });

  it("defaults to 64 points and rejects a bad count", () => {
    expect(collapseToPoint([0, 0]).points).toHaveLength(128);
    expect(() => collapseToPoint([0, 0], 0)).toThrow(RangeError);
    expect(() => collapseToPoint([0, 0], 2.5)).toThrow(RangeError);
  });
});

describe("collapseSurplus: 3 against 2 (task card acceptance)", () => {
  const from = parsePathData(MULTI_TO_FEWER.from);
  const to = parsePathData(MULTI_TO_FEWER.to);
  const match = matchContours(from, to);
  const surplus = contoursAt(from, match.unmatchedFrom);
  const targets = contoursAt(
    to,
    match.matches.map((m) => m.to),
  );
  const collapsed = collapseSurplus(surplus, targets);

  it("collapses the surplus contour to the nearest matched centroid", () => {
    expect(match.unmatchedFrom).toEqual([2]);
    expect(collapsed).toHaveLength(1);
    const result = collapsed[0]!;
    expect(result.degenerate).toBe(true);
    expect(result.points).toHaveLength(128);
    expect(result.arcLength).toBe(0);
    expect(result.signedArea).toBe(0);
    // the surplus square sits at (10, 50); the nearest matched target is the
    // square at (12, 12)
    for (let i = 0; i < 64; i += 1) {
      expect(result.points[i * 2]).toBeCloseTo(12, 9);
      expect(result.points[i * 2 + 1]).toBeCloseTo(12, 9);
    }
  });

  it("produces no NaN", () => {
    for (const sample of collapsed) {
      expect(sample.points.some((value) => Number.isNaN(value))).toBe(false);
    }
  });

  it("is deterministic", () => {
    expect(collapseSurplus(surplus, targets)).toEqual(collapsed);
  });

  it("collapses every surplus contour when there are several", () => {
    const other = parsePathData("M2 2 H22 V22 H2 Z");
    const many = collapseSurplus(contoursAt(from, [0, 1, 2]), other.contours);
    expect(many).toHaveLength(3);
    for (const sample of many) {
      expect(sample.degenerate).toBe(true);
      expect(sample.points[0]).toBeCloseTo(12, 9);
      expect(sample.points[1]).toBeCloseTo(12, 9);
    }
  });
});

describe("collapseSurplus: edge cases", () => {
  it("fades in place when there is no matched target", () => {
    const surplus = contoursAt(parsePathData(MULTI_TO_FEWER.from), [2]);
    const collapsed = collapseSurplus(surplus, []);
    expect(collapsed[0]!.points[0]).toBeCloseTo(10, 9);
    expect(collapsed[0]!.points[1]).toBeCloseTo(50, 9);
  });

  it("honours a custom point count", () => {
    const surplus = contoursAt(parsePathData(MULTI_TO_FEWER.from), [2]);
    const targets = contoursAt(parsePathData(MULTI_TO_FEWER.to), [0]);
    expect(collapseSurplus(surplus, targets, { samples: 8 })[0]!.points).toHaveLength(16);
    expect(() => collapseSurplus(surplus, targets, { samples: -1 })).toThrow(RangeError);
  });

  it("collapses a degenerate surplus contour without NaN", () => {
    const surplus = contoursAt(parsePathData(DEGENERATE_PAIR.from), [1]);
    const targets = contoursAt(parsePathData(DEGENERATE_PAIR.to), [0]);
    const collapsed = collapseSurplus(surplus, targets);
    expect(collapsed[0]!.points.some((value) => Number.isNaN(value))).toBe(false);
    expect(collapsed[0]!.degenerate).toBe(true);
  });
});

describe("match + align + fallback pipeline", () => {
  it("yields the same contour count on both sides for every fixture", () => {
    for (const fixture of ALL_FIXTURE_PAIRS) {
      const fromShape = parsePathData(fixture.from);
      const toShape = parsePathData(fixture.to);
      const match = matchContours(fromShape, toShape);

      const pairs: { from: SampledContour; to: SampledContour }[] = [];
      for (const pair of match.matches) {
        const fromSample = resampleContour(fromShape.contours[pair.from]!, { samples: 32 });
        const toSample = resampleContour(toShape.contours[pair.to]!, { samples: 32 });
        const aligned = alignContours(fromSample, toSample);
        pairs.push({
          from: fromSample,
          to: {
            points: aligned.points,
            signedArea: aligned.signedArea,
            arcLength: toSample.arcLength,
            degenerate: toSample.degenerate,
          },
        });
      }

      const collapsedFrom = collapseSurplus(
        contoursAt(fromShape, match.unmatchedFrom),
        contoursAt(
          toShape,
          match.matches.map((m) => m.to),
        ),
        { samples: 32 },
      );
      const collapsedTo = collapseSurplus(
        contoursAt(toShape, match.unmatchedTo),
        contoursAt(
          fromShape,
          match.matches.map((m) => m.from),
        ),
        { samples: 32 },
      );

      expect(pairs.length + collapsedFrom.length).toBe(fromShape.contours.length);
      expect(pairs.length + collapsedTo.length).toBe(toShape.contours.length);
      for (const sample of [...collapsedFrom, ...collapsedTo, ...pairs.flatMap((pair) => [pair.from, pair.to])]) {
        expect(sample.points.some((value) => Number.isNaN(value))).toBe(false);
        expect(sample.points.length).toBe(64);
      }
    }
  });

  it("aligns the circle and the square to a finite error", () => {
    const from = resampleShape(parsePathData(CIRCLE_TO_SQUARE.from), { samples: 64 })[0]!;
    const to = resampleShape(parsePathData(CIRCLE_TO_SQUARE.to), { samples: 64 })[0]!;
    const match = matchContours(parsePathData(CIRCLE_TO_SQUARE.from), parsePathData(CIRCLE_TO_SQUARE.to));
    expect(match.matches).toHaveLength(1);
    const aligned = alignContours(from, to);
    expect(Number.isFinite(aligned.error)).toBe(true);
    expect(aligned.points).toHaveLength(128);
  });

  it("keeps the multi-to-multi pairs matched one to one", () => {
    const fromShape = parsePathData(MULTI_TO_MULTI.from);
    const toShape = parsePathData(MULTI_TO_MULTI.to);
    const match = matchContours(fromShape, toShape);
    expect(new Set(match.matches.map((m) => m.from)).size).toBe(match.matches.length);
    expect(new Set(match.matches.map((m) => m.to)).size).toBe(match.matches.length);
  });
});
