/**
 * @fluxionkine/dom — DOM / SVG bindings.
 *
 * Binds any MotionValue to a style, attribute or transform. Depends on core
 * only; it does not know about morph (ADR-004). Writes are batched into the
 * scheduler's render phase. Implementations land in milestones M1 / M4.
 */

import type { MotionValue } from "@fluxionkine/core";

/** Stops the binding. */
export type Unbind = () => void;

export type BindStyle = (
  element: HTMLElement | SVGElement,
  property: string,
  value: MotionValue<number | string>,
) => Unbind;

export type BindAttribute = (
  element: Element,
  name: string,
  value: MotionValue<number | string>,
) => Unbind;
