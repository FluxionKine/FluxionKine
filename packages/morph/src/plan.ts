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
import { resolveOutput, resolvePrecision, resolveSamples, resolveSampling } from "./options";
import { prepareMorph } from "./planner";
import { serializeMorph, serializeMorphBezier } from "./serialize";
import type { MorphInput, MorphOptions, MorphOutput, MorphPlan, MorphSampling } from "./types";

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

interface ResolvedOptions {
  readonly samples: number;
  readonly precision: number;
  readonly sampling: MorphSampling;
  readonly output: MorphOutput;
}

function cacheKey(from: string, to: string, options: ResolvedOptions): string {
  // \u0000 cannot appear in path data, so the key is unambiguous.
  return [
    options.samples,
    options.precision,
    options.sampling,
    options.output,
    from,
    to,
  ].join("\u0000");
}

/**
 * Creates a plan that morphs `from` into `to`.
 *
 * Accepts path data (parsed here, so geometry's typed errors surface at planning
 * time) or an already parsed shape. Defaults: 64 points per contour, 3 decimals
 * (ADR-010's runtime tier), fixed sampling, polyline output.
 *
 * @throws {import("@fluxionkine/geometry").UnsupportedPathCommandError} for arcs.
 * @throws {import("@fluxionkine/geometry").PathSyntaxError} for malformed path
 *   data.
 * @throws {RangeError} for invalid `samples` / `precision` / `sampling` / `output`.
 */
export function createMorphPlan(
  from: MorphInput,
  to: MorphInput,
  options?: MorphOptions,
): MorphPlan {
  const resolved: ResolvedOptions = {
    samples: resolveSamples(options?.samples),
    precision: resolvePrecision(options?.precision),
    sampling: resolveSampling(options?.sampling),
    output: resolveOutput(options?.output),
  };

  const cacheable = typeof from === "string" && typeof to === "string";
  const key = cacheable ? cacheKey(from, to, resolved) : "";
  if (cacheable) {
    const cached = planCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const fromShape = typeof from === "string" ? parsePathData(from) : from;
  const toShape = typeof to === "string" ? parsePathData(to) : to;
  const prepared = prepareMorph(fromShape, toShape, {
    samples: resolved.samples,
    sampling: resolved.sampling,
  });

  const bezier = resolved.output === "bezier";
  // One scratch buffer for the largest pair, reused every frame.
  let largest = 0;
  for (const pair of prepared.pairs) {
    largest = Math.max(largest, pair.from.length);
  }
  const scratch = bezier ? new Float64Array(largest) : undefined;

  const plan: MorphPlan = {
    sample: (t: number): string => {
      if (!Number.isFinite(t)) {
        // ADR-002 guarantees finite progress only; morph refuses the rest
        // instead of emitting `NaN` coordinates into a path string.
        throw new RangeError(`MorphPlan.sample expects a finite progress, received ${String(t)}`);
      }
      return bezier
        ? serializeMorphBezier(prepared.pairs, t, resolved.precision, scratch)
        : serializeMorph(prepared.pairs, t, resolved.precision);
    },
  };

  if (cacheable) {
    planCache.set(key, plan);
  }
  return plan;
}
