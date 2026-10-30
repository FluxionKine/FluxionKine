/**
 * MotionValue.set cost (M3-07).
 *
 * Vitest 5 exposes `bench` as a test-context fixture: register a benchmark with
 * `bench(name, fn)` and run it with `.run()`.
 *
 * `set` is synchronous and `Object.is`-deduped, so the measured body flips the
 * value every iteration — otherwise it would measure a branch and a return.
 */

import { test } from "vitest";

import { motionValue } from "@fluxionkine/core";

import { reportBenchmark } from "./record";

let sink = 0;

const plain = motionValue(0);
let plainNext = 1;

const observed = motionValue(0);
observed.subscribe((seen) => {
  sink += seen;
});
let observedNext = 1;

const stable = motionValue(1);

test("motionValue.set", async ({ bench }) => {
  reportBenchmark(
    "motionValue.set, no subscribers",
    await bench("set, no subscribers (alternating value)", () => {
      plainNext = plainNext === 1 ? 0 : 1;
      plain.set(plainNext);
    }).run(),
  );

  reportBenchmark(
    "motionValue.set, one subscriber",
    await bench("set with one subscriber", () => {
      observedNext = observedNext === 1 ? 0 : 1;
      observed.set(observedNext);
    }).run(),
  );

  reportBenchmark(
    "motionValue.set, de-dupe",
    await bench("set to the same value (de-dupe path)", () => {
      stable.set(1);
    }).run(),
  );
});

/** Keeps the subscriber's write observable to the optimiser. */
export function readSink(): number {
  return sink;
}
