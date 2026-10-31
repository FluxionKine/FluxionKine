/// <reference types="node" />
/**
 * Opt-in corpus morph scan (M3-04, extended in v0.2 for the adaptive and bezier
 * modes).
 *
 * Skipped unless `FLUXIONKINE_REFERENCE_CORPUS` points at the licensed corpus;
 * CI never sets it, so CI stays clean-room.
 *
 * Method: within each category, take a fixed-seed sample of icons, pair them up
 * when their sub-shape counts differ by at most 2, then run the morph invariants
 * at `t ∈ {0, 0.25, 0.5, 0.75, 1}` — every output must parse, every contour must
 * close, the contour count must stay stable across `t`, and (for modes with a
 * uniform point count, which makes the expected point set computable) `t = 0` /
 * `t = 1` must reproduce the sampled source and target point sets within 1e-9 at
 * precision 12.
 *
 * Three configurations are scanned: fixed+polyline (the v0.1 behaviour),
 * fixed+bezier (v0.2 item 5) and adaptive+polyline (v0.2 item 2). The test
 * prints counts and timing percentiles only — never path data.
 */

import { describe, expect, it } from "vitest";

import {
  adaptiveSampleCount,
  parsePathData,
  resampleShape,
} from "@fluxionkine/geometry";
import type { Shape } from "@fluxionkine/geometry";

import { createMorphPlan } from "../src/index";
import type { MorphOutput, MorphSampling } from "../src/index";
import { loadCorpus } from "../../../tooling/corpus/load";
import type { CorpusIcon } from "../../../tooling/corpus/load";
import { loadIconShape } from "./corpus-support";

const corpusRoot = process.env.FLUXIONKINE_REFERENCE_CORPUS;
const corpusAvailable = typeof corpusRoot === "string" && corpusRoot.trim().length > 0;

/** Fixed seed and budget: the scan is a sample, not a full run. */
const SEED = 0x5eed_1ce;
const ICONS_PER_CATEGORY = 30;
const PAIRS_PER_CATEGORY = 3;
const SAMPLES = 32;
const PRECISION = 12;
const MAX_SUBSHAPE_GAP = 2;
/** Endpoint checks are O(n²); only run them on pairs at or below this size. */
const MAX_ENDPOINT_POINTS = 512;
const TIMES: readonly number[] = [0, 0.25, 0.5, 0.75, 1];

interface Icon {
  readonly category: string;
  readonly shape: Shape;
  readonly subshapes: number;
}

interface ScanConfig {
  readonly label: string;
  readonly sampling: MorphSampling;
  readonly output: MorphOutput;
  /** Only uniform point counts make the expected endpoint set computable here. */
  readonly checkEndpoints: boolean;
}

/** Deterministic PRNG (mulberry32): same seed, same scan. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = copy[index];
    const b = copy[swap];
    if (a !== undefined && b !== undefined) {
      copy[index] = b;
      copy[swap] = a;
    }
  }
  return copy;
}

/** Nearest-rank percentile on a sorted copy. */
function percentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[rank] ?? 0;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Anchor points of a parsed path: every `M` / `L` / `C` endpoint (control points
 * excluded), with the closing duplicate of a cubic loop dropped.
 */
function pointsOfPath(d: string): [number, number][] {
  const points: [number, number][] = [];
  for (const contour of parsePathData(d).contours) {
    const ring: [number, number][] = [];
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L" || segment.type === "C") {
        ring.push([segment.to[0], segment.to[1]]);
      }
    }
    if (ring.length > 1) {
      const first = ring[0]!;
      const last = ring[ring.length - 1]!;
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-9) {
        ring.pop();
      }
    }
    points.push(...ring);
  }
  return points;
}

function sampledPoints(shape: Shape): [number, number][] {
  const points: [number, number][] = [];
  for (const sample of resampleShape(shape, { samples: SAMPLES })) {
    const count = sample.points.length / 2;
    for (let index = 0; index < count; index += 1) {
      points.push([sample.points[index * 2] ?? 0, sample.points[index * 2 + 1] ?? 0]);
    }
  }
  return points;
}

/** Greedy nearest-neighbour multiset comparison; returns the worst distance. */
function worstMatch(actual: readonly [number, number][], expected: readonly [number, number][]): number {
  if (actual.length !== expected.length) {
    return Number.POSITIVE_INFINITY;
  }
  const remaining = [...actual];
  let worst = 0;
  for (const [ex, ey] of expected) {
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]!;
      const distance = Math.hypot(candidate[0] - ex, candidate[1] - ey);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    if (bestIndex < 0) {
      return Number.POSITIVE_INFINITY;
    }
    worst = Math.max(worst, bestDistance);
    remaining.splice(bestIndex, 1);
  }
  return worst;
}

/** Number of ring points in a parsed contour, for either output style. */
function ringPointCount(contour: { readonly segments: readonly { readonly type: string }[] }): number {
  let anchors = 0;
  for (const segment of contour.segments) {
    if (segment.type === "M" || segment.type === "L" || segment.type === "C") {
      anchors += 1;
    }
  }
  return anchors;
}

interface ScanSummary {
  readonly mode: string;
  readonly categories: number;
  readonly iconsLoaded: number;
  readonly pairs: number;
  readonly outputs: number;
  readonly endpointChecks: number;
  readonly endpointWorst: number;
  readonly contourPoints: { readonly min: number; readonly median: number; readonly max: number };
  readonly planningMs: {
    readonly count: number;
    readonly median: number;
    readonly p95: number;
    readonly max: number;
  };
  readonly frameMs: {
    readonly count: number;
    readonly median: number;
    readonly p95: number;
    readonly max: number;
  };
  readonly failures: number;
}

/** Runs one scan configuration and returns its count-only summary. */
function runScan(config: ScanConfig): ScanSummary {
  const corpus = loadCorpus(corpusRoot ?? "");
  const byCategory = new Map<string, CorpusIcon[]>();
  for (const icon of corpus.icons) {
    const list = byCategory.get(icon.category);
    if (list === undefined) {
      byCategory.set(icon.category, [icon]);
    } else {
      list.push(icon);
    }
  }

  const random = createRandom(SEED);
  const planningTimes: number[] = [];
  const frameTimes: number[] = [];
  const failures: string[] = [];
  const pointCounts: number[] = [];
  let categories = 0;
  let iconsLoaded = 0;
  let pairs = 0;
  let outputs = 0;
  let endpointChecks = 0;
  let endpointWorst = 0;

  for (const [category, icons] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    categories += 1;
    const pool: Icon[] = [];
    for (const icon of shuffled(icons, random)) {
      if (pool.length >= ICONS_PER_CATEGORY) {
        break;
      }
      const shape = loadIconShape(icon.file);
      iconsLoaded += 1;
      if (shape === null) {
        continue;
      }
      pool.push({ category, shape, subshapes: shape.contours.length });
    }

    let made = 0;
    for (let i = 0; i < pool.length && made < PAIRS_PER_CATEGORY; i += 1) {
      for (let j = i + 1; j < pool.length && made < PAIRS_PER_CATEGORY; j += 1) {
        const from = pool[i]!;
        const to = pool[j]!;
        if (Math.abs(from.subshapes - to.subshapes) > MAX_SUBSHAPE_GAP) {
          continue;
        }
        made += 1;
        pairs += 1;

        const planningStart = performance.now();
        let plan: { sample(t: number): string };
        try {
          plan = createMorphPlan(from.shape, to.shape, {
            samples: SAMPLES,
            precision: PRECISION,
            sampling: config.sampling,
            output: config.output,
          });
        } catch (error) {
          failures.push(`${category}: planning threw (${error instanceof Error ? error.name : "unknown"})`);
          continue;
        }
        planningTimes.push(performance.now() - planningStart);

        let expectedContours = -1;
        for (const t of TIMES) {
          const frameStart = performance.now();
          const d = plan.sample(t);
          frameTimes.push(performance.now() - frameStart);
          outputs += 1;
          if (/NaN|Infinity/.test(d)) {
            failures.push(`${category}/${t}: non-finite output`);
            continue;
          }
          const shape = parsePathData(d);
          if (shape.contours.length === 0) {
            failures.push(`${category}/${t}: no contours`);
          }
          if (expectedContours < 0) {
            expectedContours = shape.contours.length;
            for (const contour of shape.contours) {
              const anchors = ringPointCount(contour);
              // A cubic loop repeats the start point at the seam; the ring has
              // one point per sample, so drop the duplicate.
              pointCounts.push(config.output === "bezier" ? anchors - 1 : anchors);
            }
          } else if (shape.contours.length !== expectedContours) {
            failures.push(`${category}/${t}: contour count changed`);
          }
          if (!shape.contours.every((contour) => contour.closed)) {
            failures.push(`${category}/${t}: unclosed contour`);
          }
        }

        // Endpoint check: budget-limited and only for uniform point counts.
        const pointBudget = (from.subshapes + to.subshapes) * SAMPLES;
        if (config.checkEndpoints && pointBudget <= MAX_ENDPOINT_POINTS) {
          endpointChecks += 1;
          if (expectedContours === from.subshapes) {
            const worstFrom = worstMatch(pointsOfPath(plan.sample(0)), sampledPoints(from.shape));
            endpointWorst = Math.max(endpointWorst, worstFrom);
            if (worstFrom > 1e-9) {
              failures.push(`${category}/from: endpoint drift ${worstFrom.toExponential(2)}`);
            }
          }
          if (expectedContours === to.subshapes) {
            const worstTo = worstMatch(pointsOfPath(plan.sample(1)), sampledPoints(to.shape));
            endpointWorst = Math.max(endpointWorst, worstTo);
            if (worstTo > 1e-9) {
              failures.push(`${category}/to: endpoint drift ${worstTo.toExponential(2)}`);
            }
          }
        }
      }
    }
  }

  const summary = {
    mode: config.label,
    categories,
    iconsLoaded,
    pairs,
    outputs,
    endpointChecks,
    endpointWorst: round3(endpointWorst * 1e12) / 1e12,
    contourPoints: {
      min: pointCounts.length > 0 ? Math.min(...pointCounts) : 0,
      median: pointCounts.length > 0 ? percentile(pointCounts, 0.5) : 0,
      max: pointCounts.length > 0 ? Math.max(...pointCounts) : 0,
    },
    planningMs: {
      count: planningTimes.length,
      median: round3(percentile(planningTimes, 0.5)),
      p95: round3(percentile(planningTimes, 0.95)),
      max: round3(percentile(planningTimes, 1)),
    },
    frameMs: {
      count: frameTimes.length,
      median: round3(percentile(frameTimes, 0.5)),
      p95: round3(percentile(frameTimes, 0.95)),
      max: round3(percentile(frameTimes, 1)),
    },
    failures: failures.length,
  };
  if (failures.length > 0) {
    console.log(`corpus-morph-failures[${config.label}]`, JSON.stringify(failures.slice(0, 20), null, 2));
  }
  return summary;
}

describe.skipIf(!corpusAvailable)("corpus morph scan (opt-in, M3-04 / v0.2 modes)", () => {
  it("fixed sampling + polyline output (v0.1 behaviour)", () => {
    const summary = runScan({
      label: "fixed+polyline",
      sampling: "fixed",
      output: "polyline",
      checkEndpoints: true,
    });
    console.log("corpus-morph-scan", JSON.stringify(summary, null, 2));
    expect(summary.failures).toBe(0);
    expect(summary.pairs).toBeGreaterThan(0);
    expect(summary.categories).toBe(21);
  }, 300_000);

  it("fixed sampling + bezier output (v0.2 item 5)", () => {
    const summary = runScan({
      label: "fixed+bezier",
      sampling: "fixed",
      output: "bezier",
      checkEndpoints: true,
    });
    console.log("corpus-morph-scan", JSON.stringify(summary, null, 2));
    expect(summary.failures).toBe(0);
    expect(summary.pairs).toBeGreaterThan(0);
  }, 300_000);

  it("adaptive sampling + polyline output (v0.2 item 2)", () => {
    const summary = runScan({
      label: "adaptive+polyline",
      sampling: "adaptive",
      output: "polyline",
      // Point counts vary per pair in this mode, so the whole-shape endpoint
      // multiset is not computable here; unit tests cover endpoint exactness.
      checkEndpoints: false,
    });
    console.log("corpus-morph-scan", JSON.stringify(summary, null, 2));
    expect(summary.failures).toBe(0);
    expect(summary.pairs).toBeGreaterThan(0);
    expect(summary.contourPoints.min).toBeGreaterThanOrEqual(16);
  }, 300_000);

  it("adaptive sampling + bezier output together", () => {
    const summary = runScan({
      label: "adaptive+bezier",
      sampling: "adaptive",
      output: "bezier",
      checkEndpoints: false,
    });
    console.log("corpus-morph-scan", JSON.stringify(summary, null, 2));
    expect(summary.failures).toBe(0);
    expect(summary.pairs).toBeGreaterThan(0);
  }, 300_000);
});
