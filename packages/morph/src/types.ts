/**
 * Public contracts for `@fluxionkine/morph`.
 *
 * Types live here rather than in `index.ts` so implementation modules can import
 * them without creating an `index -> module -> index` cycle (`no-circular` in
 * `.dependency-cruiser.cjs`, ADR-004). The entry point re-exports everything, so
 * the published surface is unchanged.
 */

import type { MotionPlan } from "@fluxionkine/core";
import type { Shape } from "@fluxionkine/geometry";

/** SVG path data string, or an already parsed shape. */
export type MorphInput = string | Shape;

/**
 * How each contour pair's point count is chosen.
 *
 * - `"fixed"` (default): `samples` points per contour, identical everywhere.
 * - `"adaptive"`: `samples` is ignored; each contour gets
 *   `adaptiveSampleCount(contour)` from geometry, and each matched pair uses
 *   `max(countFrom, countTo)` so both sides still have the same count.
 */
export type MorphSampling = "fixed" | "adaptive";

/**
 * How the interpolated contour is written out.
 *
 * - `"polyline"` (default): `M … L … Z`, one vertex per sample.
 * - `"bezier"`: `M … C … Z`, a uniform Catmull-Rom spline through the same
 *   sample points, converted to cubics locally at fixed tension.
 */
export type MorphOutput = "polyline" | "bezier";

/**
 * Whether matched contours may turn while they morph (ADR-016).
 *
 * - `"none"` (default): every sample point travels in a straight line, which is
 *   the pre-ADR-016 behaviour and stays byte-identical.
 * - `"auto"`: a matched pair whose best rigid fit turns by at least
 *   `ROTATION_THRESHOLD` (20 degrees) rotates about its moving centroid and
 *   interpolates only the residual linearly. Pairs below the threshold, and
 *   pairs with a collapsed side, keep the straight-line path.
 */
export type MorphRotation = "none" | "auto";

/**
 * One link of an explicit contour correspondence table (ADR-015).
 *
 * Every link is exactly one of three states:
 *
 * - `{ from, to }`: the two contours morph into each other;
 * - `{ from, to: null }`: the source contour disappears, collapsing to its own
 *   centroid;
 * - `{ from: null, to }`: the target contour appears, growing from its own
 *   centroid.
 *
 * A table must cover both sides: every `from` index once, every `to` index once.
 * Providing one turns automatic matching off entirely.
 */
export type ContourLink =
  | { readonly from: number; readonly to: number }
  | { readonly from: number; readonly to: null }
  | { readonly from: null; readonly to: number };

export interface MorphOptions {
  /** Points per contour in `"fixed"` sampling. Default 64. Ignored when adaptive. */
  readonly samples?: number;
  /**
   * Decimals per coordinate in `sample(t)`'s output (ADR-010 runtime tier).
   * Default 3; 0..12.
   */
  readonly precision?: number;
  /** Point-count strategy. Default `"fixed"`. */
  readonly sampling?: MorphSampling;
  /** Output segment type. Default `"polyline"`. */
  readonly output?: MorphOutput;
  /**
   * Rotation interpolation (ADR-016). Default `"none"`, which is the
   * straight-line morph. `"auto"` rotates each matched pair that turns by more
   * than the threshold; it composes with `correspondence` (pairing first, then
   * rotation) and never sees a disappearing or appearing contour.
   */
  readonly rotation?: MorphRotation;
  /**
   * Explicit contour correspondence (ADR-015). When present, `matchContours` is
   * not called: the table decides every pairing, disappearance and appearance.
   * Output order is the table's order. Omit it to keep the automatic matcher.
   */
  readonly correspondence?: readonly ContourLink[];
}

/** Output is SVG path data, ready for an attribute binding. */
export type MorphPlan = MotionPlan<string>;
