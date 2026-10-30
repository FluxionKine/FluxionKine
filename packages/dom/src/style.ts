/**
 * `bindStyle` — write a `MotionValue<number | string>` into a CSS property
 * (task card M1-10).
 *
 * - The value at bind time is written synchronously, so the element matches the
 *   value immediately (no first-frame flash).
 * - Every later change is coalesced and written in the scheduler's `render`
 *   phase: any number of changes before the frame produce exactly one write,
 *   and the write is visible to bindings in the same phase.
 * - Writing the same serialized text twice is skipped.
 * - The unbind function unsubscribes **and** cancels a pending write.
 *
 * No module-level `document` / `window` access: the module is importable in
 * Node (ADR-004); DOM is only touched when an element is handed to `bindStyle`.
 */

import type { BindStyle } from "./types";
import { createCoalescedBinding } from "./internal/binding";

export const bindStyle: BindStyle = (element, property, value, options) =>
  createCoalescedBinding(
    value,
    (text: string): void => {
      // Camel-case property access, per the binding contract (`left`,
      // `transform`, `backgroundColor`, ...). Custom properties (`--x`) are out
      // of scope for v0.1.
      (element.style as unknown as Record<string, string>)[property] = text;
    },
    options,
  );
