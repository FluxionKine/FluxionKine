/**
 * `createMorphPlan` and the plan cache (M3-01).
 *
 * Planning is the expensive half — parse, sample, match, align, fallback — and
 * happens exactly once per input pair. `sample(t)` interpolates the prepared
 * arrays and formats the path string; that is the whole per-frame cost.
 *
 * Plans built from path-data strings are cached in a 64-entry LRU keyed by both
 * strings plus the resolved options, so re-planning the same pair returns the
 * *same object*. `Shape` inputs are never cached: they are mutable by reference
 * and a caller may reuse and mutate one, so a cache hit could silently serve
 * stale geometry.
 */

import { parsePathData } from "@fluxionkine/geometry";

import { LruCache } from "./cache";
import { resolvePrecision, resolveSamples } from "./options";
import { prepareMorph } from "./planner";
import { serializeMorph } from "./serialize";
import type { MorphInput, MorphOptions, MorphPlan } from "./types";

/** Number of cached plans (task card M3-01). */
const CACHE_CAPACITY: number = 64;

const planCache: LruCache<MorphPlan> = new LruCache<MorphPlan>(CACHE_CAPACITY);

/** Drops every cached plan. Useful for tests and for releasing memory. */
export function clearMorphPlanCache(): void {
  planCache.clear();
}

/** Number of plans currently cached (0..64). */
export function morphPlanCacheSize(): number {
  return planCache.size;
}

function cacheKey(from: string, to: string, samples: number, precision: number): string {
  // \u0000 cannot appear in path data, so the key is unambiguous.
  return `${samples}\u0000${precision}\u0000${from}\u0000${to}`;
}

/**
 * Creates a plan that morphs `from` into `to`.
 *
 * Accepts path data (parsed here, so geometry's typed errors surface at planning
 * time) or an already parsed shape. `options.samples` defaults to 64 and
 * `options.precision` to 3 (ADR-010's runtime tier).
 *
 * @throws {import("@fluxionkine/geometry").UnsupportedPathCommandError} for arcs.
 * @throws {import("@fluxionkine/geometry").PathSyntaxError} for malformed path
 *   data.
 * @throws {RangeError} for invalid `samples` / `precision`.
 */
export function createMorphPlan(
  from: MorphInput,
  to: MorphInput,
  options?: MorphOptions,
): MorphPlan {
  const samples = resolveSamples(options?.samples);
  const precision = resolvePrecision(options?.precision);

  const cacheable = typeof from === "string" && typeof to === "string";
  const key = cacheable ? cacheKey(from, to, samples, precision) : "";
  if (cacheable) {
    const cached = planCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const fromShape = typeof from === "string" ? parsePathData(from) : from;
  const toShape = typeof to === "string" ? parsePathData(to) : to;
  const prepared = prepareMorph(fromShape, toShape, samples);

  const plan: MorphPlan = {
    sample: (t: number): string => {
      if (!Number.isFinite(t)) {
        // ADR-002 guarantees finite progress only; morph refuses the rest
        // instead of emitting `NaN` coordinates into a path string.
        throw new RangeError(`MorphPlan.sample expects a finite progress, received ${String(t)}`);
      }
      return serializeMorph(prepared.pairs, t, precision);
    },
  };

  if (cacheable) {
    planCache.set(key, plan);
  }
  return plan;
}
