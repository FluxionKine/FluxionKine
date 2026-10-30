/// <reference types="node" />
/**
 * Opt-in corpus morph scan (M3-04).
 *
 * Skipped unless `FLUXIONKINE_REFERENCE_CORPUS` points at the licensed corpus;
 * CI never sets it, so CI stays clean-room.
 *
 * Method: within each category, take a fixed-seed sample of icons, pair them up
 * when their sub-shape counts differ by at most 2, then run M3-03's invariants
 * at `t ∈ {0, 0.25, 0.5, 0.75, 1}` — every output must parse, every contour must
 * close, the contour count must be stable across `t`, and (for pairs small
 * enough to check cheaply) `t = 0` / `t = 1` must reproduce the sampled source
 * and target point sets within 1e-9 (precision 12).
 *
 * The test prints counts and timing percentiles only. It never prints, stores or
 * snapshots corpus path data.
 */

import { describe, expect, it } from "vitest";

import { parsePathData, resampleShape } from "@fluxionkine/geometry";
import type { Shape } from "@fluxionkine/geometry";

import { createMorphPlan } from "../src/index";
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
  readonly id: string;
  readonly category: string;
  readonly shape: Shape;
  readonly subshapes: number;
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

function pointsOfShape(shape: Shape): [number, number][] {
  const points: [number, number][] = [];
  for (const contour of shape.contours) {
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L") {
        points.push([segment.to[0], segment.to[1]]);
      }
    }
  }
  return points;
}

function pointsOfPath(d: string): [number, number][] {
  return pointsOfShape(parsePathData(d));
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

describe.skipIf(!corpusAvailable)("corpus morph scan (opt-in, M3-04)", () => {
  it("morphs same-category pairs within ±2 sub-shapes and keeps the invariants", () => {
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
        pool.push({
          id: icon.id,
          category,
          shape,
          subshapes: shape.contours.length,
        });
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
            plan = createMorphPlan(from.shape, to.shape, { samples: SAMPLES, precision: PRECISION });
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
            } else if (shape.contours.length !== expectedContours) {
              failures.push(`${category}/${t}: contour count changed`);
            }
            if (!shape.contours.every((contour) => contour.closed)) {
              failures.push(`${category}/${t}: unclosed contour`);
            }
          }

          // Endpoint check: budget-limited because it is O(n²) per side.
          //
          // The t = 0 point set equals every `from` contour exactly once, unless
          // a `to` contour was surplus (its pair emits a collapsed ring), so the
          // whole-shape comparison is only valid when the pair count equals the
          // contour count on that side.
          const pointBudget = (from.subshapes + to.subshapes) * SAMPLES;
          if (pointBudget <= MAX_ENDPOINT_POINTS) {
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
      categories,
      iconsLoaded,
      pairs,
      outputs,
      endpointChecks,
      endpointWorst: round3(endpointWorst * 1e12) / 1e12,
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
    console.log("corpus-morph-scan", JSON.stringify(summary, null, 2));
    if (failures.length > 0) {
      console.log("corpus-morph-failures", JSON.stringify(failures.slice(0, 20), null, 2));
    }

    expect(failures).toEqual([]);
    expect(pairs).toBeGreaterThan(0);
    expect(categories).toBe(21);
  }, 300_000);
});
