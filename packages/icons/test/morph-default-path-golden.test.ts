/// <reference types="node" />
/**
 * Default-path golden digests for the declared icon morph pairs (ADR-015).
 *
 * Companion to `packages/morph/test/default-path-golden.test.ts`, one package up
 * where the icon registry is reachable (the engine must not depend on `icons`).
 * Two groups are pinned separately:
 *
 * - the **pilot six** were produced by the implementation that predates explicit
 *   contour correspondence; that digest must never be regenerated (ADR-015's
 *   hard guarantee);
 * - the **Wave 1 nine** were added in A4 and are pinned from the first
 *   implementation that ships them, so a future engine change (e.g. ADR-016
 *   rotation) cannot silently alter the default path of the new pairs either.
 *
 * Only the two quantisation tiers the project cares about are covered: the
 * runtime tier (3 decimals, 64 points) and the ADR-010 source-ish tier (12
 * decimals, 32 points) where no rounding hides a changed coordinate.
 */

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { createMorphPlan } from "@fluxionkine/morph";
import type { MorphOptions } from "@fluxionkine/morph";

import { MORPH_PAIRS, iconById } from "../src/catalog";
import type { MorphPair } from "../src/validate";
import { pathDataOf } from "../src/write";

const MODES: readonly { label: string; options: MorphOptions; times: readonly number[] }[] = [
  {
    label: "fixed+polyline",
    options: { samples: 64, precision: 3, sampling: "fixed", output: "polyline" },
    times: [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1],
  },
  {
    label: "fixed+bezier",
    options: { samples: 64, precision: 3, sampling: "fixed", output: "bezier" },
    times: [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1],
  },
  {
    label: "adaptive+polyline",
    options: { samples: 64, precision: 3, sampling: "adaptive", output: "polyline" },
    times: [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1],
  },
  {
    label: "adaptive+bezier@12",
    options: { samples: 32, precision: 12, sampling: "adaptive", output: "bezier" },
    times: [0, 0.5, 1],
  },
];

/** The six pairs that existed before ADR-015; keep this order. */
const PILOT_IDS: readonly string[] = [
  "menu→close",
  "plus→minus",
  "plus→close",
  "play→pause",
  "eye→eye-off",
  "lock→unlock",
];

/** Digest of the implementation that predates ADR-015. Do not regenerate. */
const PILOT_DIGEST: string = "bea1f2fcccbd2c49b0632baac335908985fa91f19014593cf469b9edf3b32ab8";

/** Wave 1's nine pairs, pinned from the first shipping implementation (A4). */
const WAVE1_DIGEST: string = "ba60508ebfe2b03332e47ed244b7e2deba117e0aa20c5d58c571744beb93daa2";

function pairId(pair: MorphPair): string {
  return `${pair.from}→${pair.to}`;
}

const PILOT_PAIRS: readonly MorphPair[] = PILOT_IDS.map((id) => {
  const pair = MORPH_PAIRS.find((candidate) => pairId(candidate) === id);
  if (pair === undefined) {
    throw new Error(`the pilot pair ${id} left the manifest`);
  }
  return pair;
});

const WAVE1_PAIRS: readonly MorphPair[] = MORPH_PAIRS.filter(
  (pair) => !PILOT_IDS.includes(pairId(pair)),
);

function digest(pairs: readonly MorphPair[]): {
  value: string;
  frames: number;
  characters: number;
} {
  const hash = createHash("sha256");
  let frames = 0;
  let characters = 0;
  for (const mode of MODES) {
    for (const t of mode.times) {
      for (const pair of pairs) {
        const from = iconById(pair.from);
        const to = iconById(pair.to);
        if (from === undefined || to === undefined) {
          throw new Error(`missing icon in pair ${pair.from} -> ${pair.to}`);
        }
        const plan = createMorphPlan(pathDataOf(from), pathDataOf(to), mode.options);
        const d = plan.sample(t);
        frames += 1;
        characters += d.length;
        hash.update(`${mode.label}\u0000${String(t)}\u0000${String(d.length)}\u0000${d}\n`);
      }
    }
  }
  return { value: hash.digest("hex"), frames, characters };
}

describe("icon pairs keep the default path byte-stable (ADR-015)", () => {
  it("pins the pilot six at the runtime and maximal tiers", () => {
    const result = digest(PILOT_PAIRS);
    expect(result.frames).toBe(6 * (7 + 7 + 7 + 3));
    process.stdout.write(
      `[golden] pilot ${result.value} frames=${result.frames} chars=${result.characters}\n`,
    );
    expect(result.value).toBe(PILOT_DIGEST);
  });

  it("pins the Wave 1 nine at the runtime and maximal tiers", () => {
    const result = digest(WAVE1_PAIRS);
    expect(result.frames).toBe(9 * (7 + 7 + 7 + 3));
    expect(WAVE1_PAIRS).toHaveLength(9);
    process.stdout.write(
      `[golden] wave1 ${result.value} frames=${result.frames} chars=${result.characters}\n`,
    );
    expect(result.value).toBe(WAVE1_DIGEST);
  });
});
