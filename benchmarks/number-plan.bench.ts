/**
 * NumberPlan cost (M3-07): the per-frame floor every number-driven plan shares.
 */

import { test } from "vitest";

import { createNumberPlan } from "@fluxionkine/core";

import { reportBenchmark } from "./record";

let sink = 0;
const plan = createNumberPlan(0, 100);
let progress = 0;

function nextProgress(): number {
  progress = progress >= 1 ? 0 : progress + 0.01;
  return progress;
}

test("NumberPlan", async ({ bench }) => {
  reportBenchmark(
    "NumberPlan.sample",
    await bench("sample(t) per frame", () => {
      sink += plan.sample(nextProgress());
    }).run(),
  );

  reportBenchmark(
    "createNumberPlan",
    await bench("createNumberPlan (planning-time cost)", () => {
      const created = createNumberPlan(0, 100);
      sink += created.sample(0.5);
    }).run(),
  );
});

/** Keeps the sampled value observable to the optimiser. */
export function readSink(): number {
  return sink;
}
