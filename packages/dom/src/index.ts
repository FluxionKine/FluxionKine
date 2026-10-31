/**
 * @fluxionkine/dom — DOM / SVG bindings.
 *
 * Binds any MotionValue to a style, attribute or transform. Depends on core
 * only; it does not know about morph (ADR-004). Writes are batched into the
 * scheduler's render phase, de-duplicated by serialized text, and released by
 * an idempotent unbind.
 *
 * Composition, not computed values: a plan's output reaches the DOM through a
 * `MotionValue` the caller owns —
 *
 * ```ts
 * const d = motionValue(menuPath);
 * const plan = createMorphPlan(menuPath, closePath);
 * bind(progress, plan, (path) => d.set(path));   // one-way transform
 * bindAttribute(pathElement, "d", d);
 * ```
 */

export type {
  BindAttribute,
  BindAttributeOptions,
  BindStyle,
  BindStyleOptions,
  BindTransform,
  BindTransformOptions,
  Unbind,
} from "./types";

export { bindAttribute } from "./attribute";
export { readPathData } from "./read-path";
export { bindStyle } from "./style";
export { bindTransform } from "./transform";
