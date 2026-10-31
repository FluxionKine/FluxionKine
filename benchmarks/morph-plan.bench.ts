/**
 * Morph planning cost (M3-07).
 *
 * Planning is the expensive half of the pipeline (parse, sample, match, align,
 * fallback). The first two cases pass `Shape` inputs, which the plan cache never
 * stores, so every iteration plans from scratch. The third measures the other
 * end: string inputs that are already in the 64-entry LRU.
 */

import { test } from "vitest";

import { parsePathData } from "@fluxionkine/geometry";
import { createMorphPlan } from "@fluxionkine/morph";

import { DENSE_A, DENSE_B, ICON_A, ICON_B, TURNED_B } from "./fixtures";
import { reportBenchmark } from "./record";

const fromShape = parsePathData(ICON_A);
const toShape = parsePathData(ICON_B);
const denseFrom = parsePathData(DENSE_A);
const denseTo = parsePathData(DENSE_B);
const turnedShape = parsePathData(TURNED_B);

// Warm the cache for the cache-hit case.
createMorphPlan(ICON_A, ICON_B);

test("createMorphPlan", async ({ bench }) => {
  reportBenchmark(
    "createMorphPlan, 64 samples",
    await bench("plan a 7-contour pair, 64 samples (Shape inputs, no cache)", () => {
      createMorphPlan(fromShape, toShape, { samples: 64 });
    }).run(),
  );

  reportBenchmark(
    "createMorphPlan, 32 samples",
    await bench("plan a 7-contour pair, 32 samples (Shape inputs, no cache)", () => {
      createMorphPlan(fromShape, toShape, { samples: 32 });
    }).run(),
  );

  reportBenchmark(
    "createMorphPlan, cache hit",
    await bench("cache hit (string inputs)", () => {
      createMorphPlan(ICON_A, ICON_B);
    }).run(),
  );

  reportBenchmark(
    "createMorphPlan, curve-heavy 7×48 cubics",
    await bench("plan a curve-heavy pair (7 contours × 48 cubics, Shape inputs)", () => {
      createMorphPlan(denseFrom, denseTo, { samples: 64 });
    }).run(),
  );

  reportBenchmark(
    "createMorphPlan, rotation auto",
    await bench("plan a 7-contour pair with rotation auto (Shape inputs, no cache)", () => {
      createMorphPlan(fromShape, turnedShape, { samples: 64, rotation: "auto" });
    }).run(),
  );
});
