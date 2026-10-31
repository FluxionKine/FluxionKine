/**
 * Morph invariants for the declared pairs (P4 gate, ADR-015).
 *
 * Every pair is sampled in all four modes at seven values of `t`, including the
 * two out-of-range ones ADR-002 allows, **with the manifest's correspondence
 * table passed to the plan** — the table is what the engine renders since
 * ADR-015, so these invariants have to hold for the real plan. For each output
 * the test asserts:
 *
 * - every coordinate is finite;
 * - the string re-parses through the geometry parser;
 * - there is exactly one contour per table link (and it does not drift with `t`);
 * - the bounding box stays inside `[-1, 25]`, the overshoot allowance the task
 *   card gives the extrapolated frames.
 *
 * This is a runtime invariant, not a visual one: the frame strips in
 * `docs/evidence/icons/` are what a human should look at.
 */

import { parsePathData } from "@fluxionkine/geometry";
import { createMorphPlan } from "@fluxionkine/morph";
import type { MorphOptions } from "@fluxionkine/morph";
import { describe, expect, it } from "vitest";

import { MORPH_PAIRS, iconById } from "../src/catalog";
import { pathDataOf } from "../src/write";

const MODES: readonly MorphOptions[] = [
  { samples: 64, sampling: "fixed", output: "polyline" },
  { samples: 64, sampling: "fixed", output: "bezier" },
  { samples: 64, sampling: "adaptive", output: "polyline" },
  { samples: 64, sampling: "adaptive", output: "bezier" },
];

const T_VALUES: readonly number[] = [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1];

interface Summary {
  readonly contours: number;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly allFinite: boolean;
}

function summarise(d: string): Summary {
  const shape = parsePathData(d);
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let allFinite = true;

  for (const contour of shape.contours) {
    for (const segment of contour.segments) {
      const points =
        segment.type === "C" ? [segment.c1, segment.c2, segment.to] : segment.type === "Z" ? [] : [segment.to];
      for (const point of points) {
        if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
          allFinite = false;
          continue;
        }
        minX = Math.min(minX, point[0]);
        minY = Math.min(minY, point[1]);
        maxX = Math.max(maxX, point[0]);
        maxY = Math.max(maxY, point[1]);
      }
    }
  }

  return { contours: shape.contours.length, minX, minY, maxX, maxY, allFinite };
}

describe("declared morph pairs", () => {
  it("exist in the registry", () => {
    for (const pair of MORPH_PAIRS) {
      expect(iconById(pair.from), pair.from).toBeDefined();
      expect(iconById(pair.to), pair.to).toBeDefined();
    }
  });

  for (const pair of MORPH_PAIRS) {
    const from = iconById(pair.from);
    const to = iconById(pair.to);
    if (from === undefined || to === undefined) {
      continue;
    }
    const fromD = pathDataOf(from);
    const toD = pathDataOf(to);

    for (const mode of MODES) {
      const label = `${pair.from} -> ${pair.to} (${mode.sampling}/${mode.output})`;

      it(`${label}: valid, finite, stable contours across t`, () => {
        const plan = createMorphPlan(fromD, toD, {
          ...mode,
          correspondence: pair.contourMap,
          ...(pair.rotation === undefined ? {} : { rotation: pair.rotation }),
        });
        let expectedContours = -1;

        for (const t of T_VALUES) {
          const d = plan.sample(t);
          const summary = summarise(d);

          expect(summary.allFinite, `${label} t=${t}: non-finite coordinate`).toBe(true);
          expect(summary.contours, `${label} t=${t}: one contour per link`).toBe(pair.contourMap.length);

          if (expectedContours < 0) {
            expectedContours = summary.contours;
          } else {
            expect(summary.contours, `${label} t=${t}: contour count drifted`).toBe(expectedContours);
          }

          expect(summary.minX, `${label} t=${t}: minX`).toBeGreaterThanOrEqual(-1);
          expect(summary.minY, `${label} t=${t}: minY`).toBeGreaterThanOrEqual(-1);
          expect(summary.maxX, `${label} t=${t}: maxX`).toBeLessThanOrEqual(25);
          expect(summary.maxY, `${label} t=${t}: maxY`).toBeLessThanOrEqual(25);
        }
      });
    }
  }

  it("never produces more contours than the union of both icons", () => {
    for (const pair of MORPH_PAIRS) {
      const from = iconById(pair.from);
      const to = iconById(pair.to);
      if (from === undefined || to === undefined) {
        continue;
      }
      const plan = createMorphPlan(pathDataOf(from), pathDataOf(to), {
        samples: 64,
        correspondence: pair.contourMap,
        ...(pair.rotation === undefined ? {} : { rotation: pair.rotation }),
      });
      expect(summarise(plan.sample(0)).contours).toBe(pair.contourMap.length);
      expect(summarise(plan.sample(0)).contours).toBeLessThanOrEqual(
        from.contours.length + to.contours.length,
      );
    }
  });
});
