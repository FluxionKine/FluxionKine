/// <reference types="node" />
/**
 * Default-path golden digests for the six declared icon morph pairs (ADR-015).
 *
 * Companion to `packages/morph/test/default-path-golden.test.ts`, one package up
 * where the icon registry is reachable (the engine must not depend on `icons`).
 * These digests were produced by the implementation that predates explicit
 * contour correspondence; a plan created without the new option must keep
 * sampling byte-identical output.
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

/** Digest of the implementation that predates ADR-015. Do not regenerate. */
const DIGEST: string = "bea1f2fcccbd2c49b0632baac335908985fa91f19014593cf469b9edf3b32ab8";

function digest(): { value: string; frames: number; characters: number } {
  const hash = createHash("sha256");
  let frames = 0;
  let characters = 0;
  for (const mode of MODES) {
    for (const t of mode.times) {
      for (const pair of MORPH_PAIRS) {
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
  it("pins every declared pair at the runtime and maximal tiers", () => {
    const result = digest();
    expect(result.frames).toBe(6 * (7 + 7 + 7 + 3));
    process.stdout.write(
      `[golden] icons ${result.value} frames=${result.frames} chars=${result.characters}\n`,
    );
    expect(result.value).toBe(DIGEST);
  });
});
