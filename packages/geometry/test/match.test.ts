import { describe, expect, it } from "vitest";

import { signedArea } from "../src/measure/area";
import { centroid } from "../src/measure/centroid";
import { matchContours } from "../src/match/match";
import { polygon } from "../src/primitives";
import { parsePathData, shapeFromContours } from "../src/shape";
import type { Contour, Point, Shape } from "../src/types";
import {
  ALL_FIXTURE_PAIRS,
  CIRCLE_TO_SQUARE,
  DEGENERATE_PAIR,
  DONUT_PAIR,
  MULTI_TO_FEWER,
  MULTI_TO_MULTI,
  TRIANGLE_TO_STAR,
} from "./fixtures/pairs";

function shapeOf(d: string): Shape {
  return parsePathData(d);
}

/** A grid of identical squares, used to push past the exact-solver limit. */
function gridShape(count: number, offset: number): Shape {
  const contours: Contour[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = (i % 10) * 10 + offset;
    const y = Math.floor(i / 10) * 10 + offset;
    contours.push(
      polygon([
        [x, y],
        [x + 5, y],
        [x + 5, y + 5],
        [x, y + 5],
      ]),
    );
  }
  return shapeFromContours(contours);
}

describe("matchContours: ordering", () => {
  it("recognises a scrambled copy of the same contours", () => {
    const from = shapeOf(MULTI_TO_MULTI.from);
    const to = shapeOf(MULTI_TO_MULTI.to);
    const result = matchContours(from, to);
    expect(result.matches.map((match) => [match.from, match.to])).toEqual([
      [0, 2],
      [1, 0],
      [2, 1],
    ]);
    expect(result.unmatchedFrom).toEqual([]);
    expect(result.unmatchedTo).toEqual([]);
    expect(result.strategy).toBe("hungarian");
  });

  it("matches a single pair", () => {
    const result = matchContours(shapeOf(CIRCLE_TO_SQUARE.from), shapeOf(CIRCLE_TO_SQUARE.to));
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]).toMatchObject({ from: 0, to: 0 });
    expect(result.totalCost).toBeGreaterThanOrEqual(0);
  });

  it("matches the triangle to the star", () => {
    const result = matchContours(shapeOf(TRIANGLE_TO_STAR.from), shapeOf(TRIANGLE_TO_STAR.to));
    expect(result.matches.map((match) => [match.from, match.to])).toEqual([[0, 0]]);
  });

  it("is deterministic", () => {
    const from = shapeOf(MULTI_TO_MULTI.from);
    const to = shapeOf(MULTI_TO_MULTI.to);
    expect(matchContours(from, to)).toEqual(matchContours(from, to));
  });
});

describe("matchContours: outer/hole separation", () => {
  it("pairs outer with outer and hole with hole", () => {
    const result = matchContours(shapeOf(DONUT_PAIR.from), shapeOf(DONUT_PAIR.to));
    expect(result.matches).toHaveLength(2);
    for (const match of result.matches) {
      expect(result.fromNesting[match.from]?.isHole).toBe(result.toNesting[match.to]?.isHole);
    }
    const kinds = result.matches.map((match) => result.fromNesting[match.from]?.isHole);
    expect(kinds.sort()).toEqual([false, true]);
  });

  it("never pairs an outer contour with a closer hole", () => {
    // The hole sits exactly where the incoming outer contour is, so a matcher
    // that ignores the kind would pair across.
    const from = shapeOf("M0 0 H10 V10 H0 Z");
    const to = shapeOf("M0 0 H100 V100 H0 Z M4.5 4.5 V5.5 H5.5 V4.5 Z");
    const result = matchContours(from, to);
    expect(result.matches.map((match) => [match.from, match.to])).toEqual([[0, 0]]);
    expect(result.unmatchedTo).toEqual([1]);
  });

  it("keeps a degenerate contour out of the hole group", () => {
    const result = matchContours(shapeOf(DEGENERATE_PAIR.from), shapeOf(DEGENERATE_PAIR.to));
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]).toMatchObject({ from: 0, to: 0 });
    expect(result.unmatchedFrom).toEqual([1]);
    expect(result.fromNesting[1]).toMatchObject({ depth: 0, isHole: false, signedArea: 0 });
  });
});

describe("matchContours: unequal counts", () => {
  it("leaves the surplus contour for the fallback", () => {
    const result = matchContours(shapeOf(MULTI_TO_FEWER.from), shapeOf(MULTI_TO_FEWER.to));
    expect(result.matches.map((match) => [match.from, match.to])).toEqual([
      [0, 0],
      [1, 1],
    ]);
    expect(result.unmatchedFrom).toEqual([2]);
    expect(result.unmatchedTo).toEqual([]);
  });

  it("reports nothing for empty shapes", () => {
    const empty: Shape = { contours: [] };
    const result = matchContours(empty, empty);
    expect(result.matches).toEqual([]);
    expect(result.unmatchedFrom).toEqual([]);
    expect(result.unmatchedTo).toEqual([]);
    expect(result.totalCost).toBe(0);
  });

  it("leaves everything unmatched when one side has no contour of that kind", () => {
    const from = shapeOf("M0 0 H10 V10 H0 Z");
    const to = shapeOf("M0 0 H100 V100 H0 Z M40 40 V60 H60 V40 Z");
    const result = matchContours(from, to);
    expect(result.matches).toHaveLength(1);
    expect(result.unmatchedTo).toEqual([1]);
  });
});

describe("matchContours: solvers", () => {
  it("uses the exact solver up to the limit", () => {
    const from = gridShape(40, 0);
    const to = gridShape(40, 1);
    expect(matchContours(from, to).strategy).toBe("hungarian");
    expect(matchContours(from, to).matches).toHaveLength(40);
  });

  it("switches to greedy above the limit and flags it", () => {
    const from = gridShape(45, 0);
    const to = gridShape(45, 1);
    const result = matchContours(from, to);
    expect(result.strategy).toBe("greedy");
    expect(result.matches).toHaveLength(45);
    expect(result.unmatchedFrom).toEqual([]);
    expect(result.unmatchedTo).toEqual([]);
  });

  it("honours an explicit solver choice and a custom limit", () => {
    const from = shapeOf(MULTI_TO_MULTI.from);
    const to = shapeOf(MULTI_TO_MULTI.to);
    expect(matchContours(from, to, { solver: "greedy" }).strategy).toBe("greedy");
    expect(matchContours(from, to, { exactLimit: 2 }).strategy).toBe("greedy");
    expect(matchContours(from, to, { exactLimit: 3 }).strategy).toBe("hungarian");
  });

  it("never costs more than greedy (task card acceptance)", () => {
    for (const fixture of ALL_FIXTURE_PAIRS) {
      const from = shapeOf(fixture.from);
      const to = shapeOf(fixture.to);
      const exact = matchContours(from, to, { solver: "hungarian" });
      const greedy = matchContours(from, to, { solver: "greedy" });
      expect(exact.matches.length).toBe(greedy.matches.length);
      expect(exact.totalCost).toBeLessThanOrEqual(greedy.totalCost + 1e-12);
    }
  });

  it("finds the optimal pairing on a case greedy gets wrong", () => {
    // Two columns of contours whose nearest pairs are crossed: greedy takes the
    // two cheapest cells and then has to pay for the rest.
    const from = shapeFromContours([
      polygon([
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ]),
      polygon([
        [100, 0],
        [110, 0],
        [110, 10],
        [100, 10],
      ]),
    ]);
    const to = shapeFromContours([
      polygon([
        [4, 0],
        [14, 0],
        [14, 10],
        [4, 10],
      ]),
      polygon([
        [96, 0],
        [106, 0],
        [106, 10],
        [96, 10],
      ]),
    ]);
    const exact = matchContours(from, to, { solver: "hungarian" });
    const greedy = matchContours(from, to, { solver: "greedy" });
    expect(exact.totalCost).toBeLessThanOrEqual(greedy.totalCost + 1e-12);
    expect(exact.matches.map((match) => [match.from, match.to])).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it("is optimal against brute force on a five-contour group", () => {
    const squares = (positions: readonly Point[]): Shape =>
      shapeFromContours(
        positions.map(([x, y]) =>
          polygon([
            [x, y],
            [x + 10, y],
            [x + 10, y + 10],
            [x, y + 10],
          ]),
        ),
      );
    const from = squares([
      [0, 0],
      [40, 0],
      [0, 40],
      [60, 30],
      [100, 0],
    ]);
    const to = squares([
      [3, 2],
      [43, 1],
      [1, 42],
      [63, 33],
      [104, 4],
    ]);

    // Recomputes the documented cost (centroid distance and area difference,
    // each normalised by the group's spread, weights 0.5 / 0.5).
    const fromInfo = from.contours.map((contour) => ({ centre: centroid(contour), area: signedArea(contour) }));
    const toInfo = to.contours.map((contour) => ({ centre: centroid(contour), area: signedArea(contour) }));
    let maxDistance = 0;
    let maxArea = 0;
    for (const a of fromInfo) {
      maxArea = Math.max(maxArea, Math.abs(a.area));
      for (const b of toInfo) {
        maxDistance = Math.max(
          maxDistance,
          Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]),
        );
      }
    }
    for (const b of toInfo) {
      maxArea = Math.max(maxArea, Math.abs(b.area));
    }
    const pairCost = (i: number, j: number): number => {
      const a = fromInfo[i];
      const b = toInfo[j];
      if (a === undefined || b === undefined) {
        return Number.POSITIVE_INFINITY;
      }
      const distance = Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]);
      return 0.5 * (distance / maxDistance) + 0.5 * (Math.abs(a.area - b.area) / maxArea);
    };

    let best = Number.POSITIVE_INFINITY;
    const permute = (remaining: readonly number[], prefix: readonly number[]): void => {
      if (remaining.length === 0) {
        let total = 0;
        for (let i = 0; i < prefix.length; i += 1) {
          total += pairCost(i, prefix[i] ?? 0);
        }
        best = Math.min(best, total);
        return;
      }
      for (let k = 0; k < remaining.length; k += 1) {
        permute(
          [...remaining.slice(0, k), ...remaining.slice(k + 1)],
          [...prefix, remaining[k] ?? 0],
        );
      }
    };
    permute([0, 1, 2, 3, 4], []);

    const result = matchContours(from, to);
    expect(result.matches).toHaveLength(5);
    expect(result.totalCost).toBeCloseTo(best, 12);
  });
});

describe("matchContours: options", () => {
  it("rejects invalid weights and limits", () => {
    const from = shapeOf(CIRCLE_TO_SQUARE.from);
    const to = shapeOf(CIRCLE_TO_SQUARE.to);
    expect(() => matchContours(from, to, { centroidWeight: -1 })).toThrow(RangeError);
    expect(() => matchContours(from, to, { areaWeight: Number.NaN })).toThrow(RangeError);
    expect(() => matchContours(from, to, { exactLimit: 0 })).toThrow(RangeError);
  });

  it("accepts a centroid-only cost", () => {
    const from = shapeOf(MULTI_TO_MULTI.from);
    const to = shapeOf(MULTI_TO_MULTI.to);
    const result = matchContours(from, to, { centroidWeight: 1, areaWeight: 0 });
    expect(result.matches.map((match) => [match.from, match.to])).toEqual([
      [0, 2],
      [1, 0],
      [2, 1],
    ]);
  });
});
