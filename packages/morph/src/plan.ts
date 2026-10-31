/**
 * `createMorphPlan` and the plan cache (M3-01).
 *
 * Planning is the expensive half — parse, sample, match, align, fallback — and
 * happens exactly once per input pair. `sample(t)` interpolates the prepared
 * arrays and formats the path string; that is the whole per-frame cost.
 *
 * Plans built from path-data strings are cached in a 64-entry LRU keyed by both
 * strings plus the resolved options — including the explicit correspondence
 * table when one is given (ADR-015 §7), so two different tables can never share
 * an entry — so re-planning the same pair returns the *same object*. `Shape`
 * inputs are never cached: they are mutable by reference and a caller may reuse
 * and mutate one, so a cache hit could silently serve stale geometry.
 */

import { parsePathData } from "@fluxionkine/geometry";

import { LruCache } from "./cache";
import { normalizeCorrespondence, resolveCorrespondence } from "./correspondence";
import type { CorrespondenceTable } from "./correspondence";
import {
  resolveOutput,
  resolvePrecision,
  resolveRotation,
  resolveSamples,
  resolveSampling,
} from "./options";
import { prepareMorph } from "./planner";
import { serializeMorph, serializeMorphBezier } from "./serialize";
import type {
  MorphInput,
  MorphOptions,
  MorphOutput,
  MorphPlan,
  MorphRotation,
  MorphSampling,
} from "./types";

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
  readonly rotation: MorphRotation;
}

function cacheKey(
  from: string,
  to: string,
  options: ResolvedOptions,
  correspondence: string | undefined,
): string {
  // \u0000 cannot appear in path data, so the key is unambiguous.
  return [
    options.samples,
    options.precision,
    options.sampling,
    options.output,
    // ADR-016: the rotation mode changes the planned frames, so it is part of
    // the identity of a plan; `"none"` never collides with `"auto"`.
    options.rotation,
    // `-` marks "no table"; a table's own key is a `from>to` list (ADR-015 §7).
    correspondence ?? "-",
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
 * Pass `correspondence` to state the pairing, the disappearing and the appearing
 * contours yourself (ADR-015). The table is validated before anything is
 * planned, and its normalized form joins the cache key; omitting it keeps the
 * automatic matcher and reproduces the pre-ADR-015 output byte for byte.
 *
 * Pass `rotation: "auto"` to turn matched contours instead of sliding them
 * (ADR-016). A pair rotates only when its best rigid fit exceeds the threshold,
 * so pairs below it - and every pair without the option - keep the straight-line
 * path and the pre-ADR-016 bytes. The mode joins the cache key, so `"none"` and
 * `"auto"` never share a plan.
 *
 * @throws {import("@fluxionkine/geometry").UnsupportedPathCommandError} for arcs.
 * @throws {import("@fluxionkine/geometry").PathSyntaxError} for malformed path
 *   data.
 * @throws {RangeError} for invalid `samples` / `precision` / `sampling` /
 *   `output` / `rotation`, and for an incomplete, duplicated or out-of-range
 *   `correspondence` table (a `RangeError` named `"MorphCorrespondenceError"`;
 *   see ADR-015 §4).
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
    rotation: resolveRotation(options?.rotation),
  };

  // Structural validation does not need geometry, so a malformed table is
  // rejected before path parsing and can never reach the cache.
  const table: CorrespondenceTable | undefined =
    options?.correspondence === undefined ? undefined : normalizeCorrespondence(options.correspondence);

  const cacheable = typeof from === "string" && typeof to === "string";
  const key = cacheable ? cacheKey(from, to, resolved, table?.key) : "";
  if (cacheable) {
    const cached = planCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const fromShape = typeof from === "string" ? parsePathData(from) : from;
  const toShape = typeof to === "string" ? parsePathData(to) : to;
  const entries = table === undefined ? undefined : resolveCorrespondence(table, fromShape, toShape);
  const prepared = prepareMorph(fromShape, toShape, {
    samples: resolved.samples,
    sampling: resolved.sampling,
    rotation: resolved.rotation,
    // `exactOptionalPropertyTypes`: omit the key rather than pass `undefined`.
    ...(entries === undefined ? {} : { correspondence: entries }),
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
