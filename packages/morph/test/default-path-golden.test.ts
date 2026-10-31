/// <reference types="node" />
/**
 * Default-path golden digests (ADR-015 gate).
 *
 * `createMorphPlan` is allowed to grow new opt-in options, but the behaviour of
 * a plan created **without** them is frozen: same input, same bytes out. These
 * digests were produced by the pre-ADR-015 implementation and are the evidence
 * that adding explicit contour correspondence changed nothing on the default
 * path.
 *
 * Two grids, deliberately different from each other:
 *
 * - runtime tier: the four sampling/output modes at 64 points and 3 decimals,
 *   over nine progresses including the out-of-range ones ADR-002 allows;
 * - maximal tier: 32 points and 12 decimals, where any perturbation of a
 *   coordinate shows up in the string instead of being rounded away.
 *
 * The hand-written fixture pairs are used because they cover the shapes the
 * planner must treat specially: a single contour, a hole, unequal contour
 * counts (collapse), and a degenerate sub-path.
 */

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import type { MorphOptions } from "../src/index";
import { createMorphPlan } from "../src/index";
import { ALL_MORPH_FIXTURES } from "./fixtures";

interface Mode {
  readonly label: string;
  readonly options: MorphOptions;
  readonly times: readonly number[];
}

const RUNTIME_TIMES: readonly number[] = [-0.25, 0, 0.125, 0.25, 0.5, 0.75, 0.875, 1, 1.25];
const MAXIMAL_TIMES: readonly number[] = [-0.1, 0, 0.5, 1, 1.1];

const MODES: readonly Mode[] = [
  {
    label: "fixed+polyline",
    options: { samples: 64, precision: 3, sampling: "fixed", output: "polyline" },
    times: RUNTIME_TIMES,
  },
  {
    label: "fixed+bezier",
    options: { samples: 64, precision: 3, sampling: "fixed", output: "bezier" },
    times: RUNTIME_TIMES,
  },
  {
    label: "adaptive+polyline",
    options: { samples: 64, precision: 3, sampling: "adaptive", output: "polyline" },
    times: RUNTIME_TIMES,
  },
  {
    label: "adaptive+bezier",
    options: { samples: 64, precision: 3, sampling: "adaptive", output: "bezier" },
    times: RUNTIME_TIMES,
  },
  {
    label: "fixed+polyline@12",
    options: { samples: 32, precision: 12, sampling: "fixed", output: "polyline" },
    times: MAXIMAL_TIMES,
  },
  {
    label: "adaptive+bezier@12",
    options: { samples: 32, precision: 12, sampling: "adaptive", output: "bezier" },
    times: MAXIMAL_TIMES,
  },
];

/** Digests of the implementation that predates ADR-015. Do not regenerate. */
const RUNTIME_DIGEST: string = "483fe188865c4463ee88eee7b94d38db2476f3908470f51ffb24f9e889247e4d";
const MAXIMAL_DIGEST: string = "48ceb3a9860549f4666d525ebcc7da3fdedd4a6db9f05ba0a06a937b4c00f892";

function digest(modes: readonly Mode[]): { value: string; frames: number; characters: number } {
  const hash = createHash("sha256");
  let frames = 0;
  let characters = 0;
  for (const mode of modes) {
    for (const t of mode.times) {
      for (const pair of ALL_MORPH_FIXTURES) {
        const plan = createMorphPlan(pair.from, pair.to, mode.options);
        const d = plan.sample(t);
        frames += 1;
        characters += d.length;
        // Length-prefixed so a shifted field boundary cannot alias.
        hash.update(`${mode.label}\u0000${String(t)}\u0000${String(d.length)}\u0000${d}\n`);
      }
    }
  }
  return { value: hash.digest("hex"), frames, characters };
}

describe("default path is byte-stable (ADR-015)", () => {
  it("runtime tier: 6 fixtures x 4 modes x 9 progresses", () => {
    const result = digest(MODES.slice(0, 4));
    expect(result.frames).toBe(6 * 4 * 9);
    process.stdout.write(
      `[golden] runtime ${result.value} frames=${result.frames} chars=${result.characters}\n`,
    );
    expect(result.value).toBe(RUNTIME_DIGEST);
  });

  it("maximal tier: 6 fixtures x 2 modes x 5 progresses at 12 decimals", () => {
    const result = digest(MODES.slice(4));
    expect(result.frames).toBe(6 * 2 * 5);
    process.stdout.write(
      `[golden] maximal ${result.value} frames=${result.frames} chars=${result.characters}\n`,
    );
    expect(result.value).toBe(MAXIMAL_DIGEST);
  });
});
