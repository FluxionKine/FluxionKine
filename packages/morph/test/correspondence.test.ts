/// <reference types="node" />
/**
 * Explicit contour correspondence (ADR-015, Q0 gate).
 *
 * Covers the four promises of the ADR that are not already pinned by the golden
 * digests:
 *
 * - the three link states do what they say (pair / disappear / appear);
 * - a table that reproduces the automatic matcher produces the same output, so
 *   the explicit path is the same arithmetic, not a second interpolation;
 * - every illegal table throws the typed error, with the offending link index;
 * - the plan cache distinguishes tables (ADR-015 §7).
 */

import type { Contour, Shape } from "@fluxionkine/geometry";
import { parsePathData } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import { MorphCorrespondenceError } from "../src/correspondence";
import { clearMorphPlanCache, createMorphPlan, morphPlanCacheSize } from "../src/index";
import type { ContourLink } from "../src/index";
import { DONUT_PAIR, MULTI_TO_FEWER } from "./fixtures";

/** A square with a square hole: 1 outer contour. */
const SQUARE: string = "M0 0 H100 V100 H0 Z";

/** The same square with a 20 x 20 hole: outer + hole. */
const SQUARE_WITH_HOLE: string = "M0 0 H100 V100 H0 Z M40 40 V60 H60 V40 Z";

/** Splits path data into its `M … Z` sub-paths, keeping the command letter. */
function subpaths(d: string): string[] {
  return d.split(" M ").map((part, index) => (index === 0 ? part : `M ${part}`));
}

function contourOf(d: string, index: number): Contour {
  const shape: Shape = parsePathData(d);
  const contour = shape.contours[index];
  if (contour === undefined) {
    throw new Error(`no contour ${index} in ${d}`);
  }
  return contour;
}

/** Distinct vertices of a contour, as `x,y` strings. */
function distinctVertices(contour: Contour): Set<string> {
  const seen = new Set<string>();
  for (const segment of contour.segments) {
    if (segment.type === "Z") {
      continue;
    }
    seen.add(`${String(segment.to[0])},${String(segment.to[1])}`);
  }
  return seen;
}

function expectCorrespondenceError(
  run: () => unknown,
  fragment: string,
  link: number | null = null,
): void {
  let caught: unknown;
  try {
    run();
  } catch (error: unknown) {
    caught = error;
  }
  expect(caught, "expected the table to be rejected").toBeInstanceOf(MorphCorrespondenceError);
  expect(caught).toBeInstanceOf(RangeError);
  const error = caught as MorphCorrespondenceError;
  expect(error.name).toBe("MorphCorrespondenceError");
  expect(error.message).toContain(fragment);
  if (link !== null) {
    expect(error.link).toBe(link);
  }
}

describe("explicit correspondence", () => {
  it("an all-pairs table reproduces the automatic matcher byte for byte", () => {
    const table: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
    ];
    const automatic = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, { samples: 64 });
    const explicit = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, {
      samples: 64,
      correspondence: table,
    });
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(explicit.sample(t)).toBe(automatic.sample(t));
    }
  });

  it("a vanished contour collapses onto its own centroid", () => {
    const table: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ];
    const plan = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to, {
      samples: 32,
      correspondence: table,
    });

    // Table order, so the vanishing square is the second output contour.
    const atStart = contourOf(plan.sample(0), 1);
    const atEnd = contourOf(plan.sample(1), 1);
    expect(distinctVertices(atStart).size).toBeGreaterThan(1);
    expect(distinctVertices(atEnd).size).toBe(1);
    // (50, 10) is the centre of the middle 20x20 square in THREE_SQUARES.
    expect([...distinctVertices(atEnd)][0]).toBe("50,10");
    // Three output contours: the two real pairs and the collapsed one.
    expect(parsePathData(plan.sample(1)).contours.length).toBe(3);
  });

  it("an appeared contour grows out of its own centroid", () => {
    const table: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: null, to: 1 },
    ];
    const plan = createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { samples: 32, correspondence: table });
    const atStart = contourOf(plan.sample(0), 1);
    const atEnd = contourOf(plan.sample(1), 1);
    expect(distinctVertices(atStart).size).toBe(1);
    // The 20x20 hole sits at 40..60, so its centroid is (50, 50).
    expect([...distinctVertices(atStart)][0]).toBe("50,50");
    expect(distinctVertices(atEnd).size).toBeGreaterThan(1);
  });

  it("honours the table's order instead of sorting it", () => {
    const forward: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
    ];
    const reversed: readonly ContourLink[] = [
      { from: 1, to: 1 },
      { from: 0, to: 0 },
    ];
    const a = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, {
      samples: 8,
      correspondence: forward,
    }).sample(0.5);
    const b = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, {
      samples: 8,
      correspondence: reversed,
    }).sample(0.5);
    // `subpaths` keeps each `M … Z` intact so the comparison is per contour.
    const [a0, a1] = subpaths(a);
    const [b0, b1] = subpaths(b);
    expect(a0).toBeDefined();
    expect(a1).toBeDefined();
    expect(b0).toBe(a1);
    expect(b1).toBe(a0);
  });

  it("works with adaptive sampling and bezier output", () => {
    const table: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ];
    const plan = createMorphPlan(MULTI_TO_FEWER.from, MULTI_TO_FEWER.to, {
      sampling: "adaptive",
      output: "bezier",
      correspondence: table,
    });
    const d = plan.sample(0.5);
    expect(d).toContain("C");
    expect(parsePathData(d).contours.length).toBe(3);
  });

  it("is deterministic for uncached Shape inputs", () => {
    const table: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ];
    const options = { samples: 16, correspondence: table } as const;
    const first = createMorphPlan(parsePathData(MULTI_TO_FEWER.from), parsePathData(MULTI_TO_FEWER.to), options);
    const second = createMorphPlan(parsePathData(MULTI_TO_FEWER.from), parsePathData(MULTI_TO_FEWER.to), options);
    for (const t of [0, 0.3, 0.5, 1]) {
      expect(first.sample(t)).toBe(second.sample(t));
    }
  });

  it("caches per table: different tables are different entries", () => {
    clearMorphPlanCache();
    const identity: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
    ];
    const swapped: readonly ContourLink[] = [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ];
    const a = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, { samples: 64, correspondence: identity });
    expect(morphPlanCacheSize()).toBe(1);
    const aAgain = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, { samples: 64, correspondence: identity });
    expect(aAgain).toBe(a);
    const b = createMorphPlan(DONUT_PAIR.from, DONUT_PAIR.to, { samples: 64, correspondence: swapped });
    expect(morphPlanCacheSize()).toBe(2);
    expect(b).not.toBe(a);
    expect(b.sample(0.5)).not.toBe(a.sample(0.5));
    expect(morphPlanCacheSize()).toBe(2);
  });

  describe("rejects an illegal table", () => {
    const any = (value: unknown): readonly ContourLink[] => value as readonly ContourLink[];

    it("that is not an array", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: any("0>0") }),
        "must be an array",
        -1,
      );
    });

    it("whose link is not an object", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: any([42]) }),
        "must be an object with from and to",
        0,
      );
    });

    it("with a negative or fractional index", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: any([{ from: -1, to: null }]) }),
        "correspondence[0].from must be a non-negative integer or null",
        0,
      );
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: any([{ from: 0, to: 0.5 }]) }),
        "correspondence[0].to must be a non-negative integer or null",
        0,
      );
    });

    it("whose link has neither side", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: any([{ from: null, to: null }]) }),
        "has neither a from nor a to index",
        0,
      );
    });

    it("with an out-of-range from index", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, {
          correspondence: [
            { from: 0, to: 0 },
            { from: 1, to: 1 },
          ],
        }),
        "from is 1, but the from shape has 1 contours",
        1,
      );
    });

    it("with an out-of-range to index", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE_WITH_HOLE, SQUARE, {
          correspondence: [
            { from: 0, to: 0 },
            { from: 1, to: 1 },
          ],
        }),
        "to is 1, but the to shape has 1 contours",
        1,
      );
    });

    it("that maps one source contour twice", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE_WITH_HOLE, SQUARE_WITH_HOLE, {
          correspondence: [
            { from: 0, to: 0 },
            { from: 0, to: 1 },
            { from: 1, to: null },
          ],
        }),
        "is already mapped by correspondence[0]",
        1,
      );
    });

    it("that claims one target twice", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE_WITH_HOLE, SQUARE_WITH_HOLE, {
          correspondence: [
            { from: 0, to: 0 },
            { from: 1, to: 0 },
          ],
        }),
        "is already mapped by correspondence[0]",
        1,
      );
    });

    it("that forgets a source contour", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE_WITH_HOLE, SQUARE, { correspondence: [{ from: 0, to: 0 }] }),
        "the from shape has contours with no entry: 1",
        null,
      );
    });

    it("that forgets a target contour", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: [{ from: 0, to: 0 }] }),
        "the to shape has contours with no entry: 1",
        null,
      );
    });

    it("that is empty for a non-empty shape", () => {
      expectCorrespondenceError(
        () => createMorphPlan(SQUARE, SQUARE, { correspondence: [] }),
        "the from shape has contours with no entry: 0",
        null,
      );
    });
  });

  it("does not pollute the cache with a rejected table", () => {
    clearMorphPlanCache();
    expect(() => createMorphPlan(SQUARE, SQUARE_WITH_HOLE, { correspondence: [] })).toThrow(
      MorphCorrespondenceError,
    );
    expect(morphPlanCacheSize()).toBe(0);
  });
});
