/**
 * `bindAttribute` — write a `MotionValue<number | string>` into an attribute
 * (task card M4-01).
 *
 * Coalescing, de-duplication and unbind semantics are shared with `bindStyle`
 * (see `internal/binding.ts`); only the sink differs. The canonical use is an
 * SVG path: `bindAttribute(path, "d", morphValue)`.
 *
 * No module-level DOM access: the module is importable in Node (ADR-004); DOM
 * is only touched when an element is handed in.
 */

import type { MotionValue } from "@fluxionkine/core";
import type { BindAttribute } from "./types";
import { createCoalescedBinding } from "./internal/binding";

export const bindAttribute: BindAttribute = (
  element: Element,
  name: string,
  value: MotionValue<number | string>,
  options,
) =>
  createCoalescedBinding(value, (text: string): void => {
    element.setAttribute(name, text);
  }, options);
