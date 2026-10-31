/**
 * Allocation and read costs for the v0.2 public-surface additions (ADR-011):
 * `TransformPlan.sampleInto` vs `sample`, and `MotionValue.getVelocity()`.
 *
 * Why this benchmark exists: "zero allocation per frame" is a claim, and the v0.1
 * report had to mark it "not verified". The pairs below measure the same plan
 * called with a fresh object versus a reused one, so the delta is the allocation
 * the change removes.
 */

import { test } from "vitest";

import { createTransformPlan, motionValue, sampleInto } from "@fluxionkine/core";
import type { Transform2D } from "@fluxionkine/core";

import { reportBenchmark } from "./record";

let sink = 0;
let progress = 0;

function nextProgress(): number {
  progress = progress >= 1 ? 0 : progress + 0.01;
  return progress;
}

const FROM: Transform2D = { x: 0, y: 0, rotate: 0, scale: 1 };
const TO: Transform2D = { x: 240, y: 96, rotate: 135, scale: 1.4 };
const plan = createTransformPlan(FROM, TO);
const buffer: Transform2D = { x: 0, y: 0, rotate: 0, scale: 1 };

/**
 * Ring of live objects: each call stores its result somewhere the optimiser
 * cannot elide, which is the case `sampleInto` actually exists for. A tight
 * loop that consumes the record immediately gets its allocation scalar-replaced
 * — that is why the non-escaping numbers below look identical.
 */
const RING = 256;
const ring: Transform2D[] = Array.from({ length: RING }, () => ({
  x: 0,
  y: 0,
  rotate: 0,
  scale: 1,
}));
let cursor = 0;

test("TransformPlan output allocation", async ({ bench }) => {
  reportBenchmark(
    "TransformPlan.sample (allocates a record)",
    await bench("sample(t) — fresh { x, y, rotate, scale } per call", () => {
      sink += plan.sample(nextProgress()).x;
    }).run(),
  );

  reportBenchmark(
    "TransformPlan.sampleInto (reuses a buffer)",
    await bench("sampleInto(plan, t, buffer) — caller-owned object", () => {
      sink += sampleInto(plan, nextProgress(), buffer).x;
    }).run(),
  );

  reportBenchmark(
    "TransformPlan.sample, result escapes into a ring",
    await bench("sample(t) stored into a 256-slot ring", () => {
      const out = plan.sample(nextProgress());
      ring[cursor] = out;
      cursor = cursor + 1 < RING ? cursor + 1 : 0;
      sink += out.x;
    }).run(),
  );

  reportBenchmark(
    "TransformPlan.sampleInto, into ring slots",
    await bench("sampleInto(plan, t, ring[i]) — reuses 256 live slots", () => {
      const slot = ring[cursor];
      if (slot !== undefined) {
        sink += sampleInto(plan, nextProgress(), slot).x;
      }
      cursor = cursor + 1 < RING ? cursor + 1 : 0;
    }).run(),
  );
});

test("MotionValue.getVelocity", async ({ bench }) => {
  const value = motionValue(0);
  reportBenchmark(
    "MotionValue.getVelocity",
    await bench("getVelocity() on an undriven value", () => {
      sink += value.getVelocity();
    }).run(),
  );
});

/** Keeps the arithmetic observable to the optimiser. */
export function readSink(): number {
  return sink;
}
