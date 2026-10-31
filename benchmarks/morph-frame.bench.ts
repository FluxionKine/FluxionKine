/**
 * Morph per-frame cost (M3-07): `sample(t)` on a prepared plan.
 *
 * This is the number that matters for animation: it runs every frame, so it must
 * stay far below a frame budget (16.7 ms at 60 fps). The plans are created once,
 * outside the measured bodies, at the default 64 points per contour.
 */

import { test } from "vitest";

import { createMorphPlan } from "@fluxionkine/morph";

import { ICON_A, ICON_B, TURNED_B } from "./fixtures";
import { reportBenchmark } from "./record";

let sink = 0;
let progress = 0;

function nextProgress(): number {
  progress = progress >= 1 ? 0 : progress + 0.01;
  return progress;
}

const coarse = createMorphPlan(ICON_A, ICON_B);
const fine = createMorphPlan(ICON_A, ICON_B, { precision: 6 });
// Seven pairs, every one turning 45 degrees: the ADR-016 frame path.
const turning = createMorphPlan(ICON_A, TURNED_B, { rotation: "auto" });

test("MorphPlan.sample", async ({ bench }) => {
  reportBenchmark(
    "MorphPlan.sample, precision 3",
    await bench("sample(t), 7 contours × 64 points, precision 3 (default)", () => {
      sink += coarse.sample(nextProgress()).length;
    }).run(),
  );

  reportBenchmark(
    "MorphPlan.sample, precision 6",
    await bench("sample(t), 7 contours × 64 points, precision 6", () => {
      sink += fine.sample(nextProgress()).length;
    }).run(),
  );

  reportBenchmark(
    "MorphPlan.sample, rotation auto",
    await bench("sample(t), 7 rotated contours × 64 points (rotation: auto)", () => {
      sink += turning.sample(nextProgress()).length;
    }).run(),
  );
});

/** Keeps the serialized length observable to the optimiser. */
export function readSink(): number {
  return sink;
}
