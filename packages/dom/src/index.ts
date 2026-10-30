/**
 * @fluxionkine/dom — DOM / SVG bindings.
 *
 * Binds any MotionValue to a style, attribute or transform. Depends on core
 * only; it does not know about morph (ADR-004). Writes are batched into the
 * scheduler's render phase.
 */

export type { BindAttribute, BindStyle, BindStyleOptions, Unbind } from "./types";

export { bindStyle } from "./style";
