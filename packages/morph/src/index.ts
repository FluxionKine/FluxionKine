/**
 * @fluxionkine/morph — shape morphing.
 *
 * Expensive work (normalize, sample, match, align) happens once in planning;
 * `sample(t)` only interpolates. Depends on geometry and core only (ADR-004).
 * Scope for v0.1: closed filled contours including holes (ADR-005).
 *
 * ```ts
 * const plan = createMorphPlan("M0 0 H10 V10 H0 Z", "M0 0 H20 V20 H0 Z");
 * element.setAttribute("d", plan.sample(progress));
 * ```
 *
 * The output is a polyline path (`M … L … Z` per contour), not the input's
 * curves; ADR-009 records that trade-off.
 */

export type { MorphInput, MorphOptions, MorphPlan } from "./types";
export { createMorphPlan, clearMorphPlanCache, morphPlanCacheSize } from "./plan";
export { DEFAULT_PRECISION, MAX_PRECISION, formatNumber } from "./format";
