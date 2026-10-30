/**
 * `bindTransform` — write a `MotionValue<string>` into `element.style.transform`
 * (task card M4-01).
 *
 * The expected input is the output of core's `toCssTransform` (M3-06) or any
 * hand-written transform string, so this binding never parses or composes
 * transforms itself: a transform is a plan output, not a value the renderer
 * understands (ADR-001 forbids the binding knowing how values are produced).
 *
 * Coalescing, de-duplication and unbind semantics are shared with `bindStyle`.
 */

import type { MotionValue } from "@fluxionkine/core";
import type { BindTransform } from "./types";
import { createCoalescedBinding } from "./internal/binding";

export const bindTransform: BindTransform = (
  element: HTMLElement | SVGElement,
  value: MotionValue<string>,
  options,
) =>
  createCoalescedBinding(value, (text: string): void => {
    element.style.transform = text;
  }, options);
