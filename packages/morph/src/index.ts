/**
 * @fluxionkine/morph — shape morphing.
 *
 * Expensive work (normalize, sample, match, align) happens once in planning;
 * `sample(t)` only interpolates. Depends on geometry and core only (ADR-004).
 * Scope: closed filled contours including holes (ADR-005).
 *
 * ```ts
 * const plan = createMorphPlan("M0 0 H10 V10 H0 Z", "M0 0 H20 V20 H0 Z");
 * element.setAttribute("d", plan.sample(progress));
 * ```
 *
 * Output is either a polyline (`M … L … Z`, the default) or a cubic spline
 * (`M … C … Z`, `output: "bezier"`); ADR-009 records that trade-off. Sampling
 * is fixed by default and curvature-aware with `sampling: "adaptive"`.
 * `correspondence` states the pairing (ADR-015) and `rotation: "auto"` turns
 * matched contours instead of sliding them (ADR-016).
 */

export type {
  ContourLink,
  MorphInput,
  MorphOptions,
  MorphOutput,
  MorphPlan,
  MorphRotation,
  MorphSampling,
} from "./types";
export { createMorphPlan, clearMorphPlanCache, morphPlanCacheSize } from "./plan";
export { DEFAULT_PRECISION, MAX_PRECISION, formatNumber } from "./format";
export { DEFAULT_OUTPUT, DEFAULT_ROTATION, DEFAULT_SAMPLING } from "./options";
