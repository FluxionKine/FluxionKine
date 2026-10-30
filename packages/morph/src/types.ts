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

export interface MorphOptions {
  /** Points per contour. Fixed sampling in v0.1. Default 64. */
  readonly samples?: number;
  /**
   * Decimals per coordinate in `sample(t)`'s output (ADR-010 runtime tier).
   * Default 3; 0..12.
   */
  readonly precision?: number;
}

/** Output is SVG path data, ready for an attribute binding. */
export type MorphPlan = MotionPlan<string>;
