/**
 * @fluxionkine/morph — shape morphing.
 *
 * Expensive work (normalize, sample, match, align) happens once in planning;
 * `sample(t)` only interpolates. Depends on geometry and core only (ADR-004).
 * Scope for v0.1: closed filled contours incl. holes (ADR-005).
 * Implementations land in milestone M3.
 */

import type { MotionPlan } from "@fluxionkine/core";
import type { Shape } from "@fluxionkine/geometry";

/** SVG path data string, or an already parsed shape. */
export type MorphInput = string | Shape;

export interface MorphOptions {
  /** Points per contour. Fixed sampling in v0.1. */
  samples?: number;
}

/** Output is SVG path data, ready for an attribute binding. */
export type MorphPlan = MotionPlan<string>;
