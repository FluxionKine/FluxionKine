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

import { getDefaultScheduler } from "@fluxionkine/core";
import type { FrameTask, MotionValue, Scheduler } from "@fluxionkine/core";
import type { BindStyle, Unbind } from "./types";

function writeStyle(
  element: HTMLElement | SVGElement,
  property: string,
  text: string,
): void {
  // Camel-case property access, per the binding contract (`left`, `transform`,
  // `backgroundColor`, ...). Custom properties (`--x`) are out of scope for M1.
  (element.style as unknown as Record<string, string>)[property] = text;
}

export const bindStyle: BindStyle = (
  element: HTMLElement | SVGElement,
  property: string,
  value: MotionValue<number | string>,
  options,
): Unbind => {
  const scheduler: Scheduler = options?.scheduler ?? getDefaultScheduler();
  const unit = options?.unit ?? "";

  let active = true;
  let scheduled = false;
  let hasPending = false;
  let pending: number | string = value.get();
  let lastText: string | null = null;

  const format = (next: number | string): string =>
    typeof next === "number" ? `${next}${unit}` : next;

  const apply = (next: number | string): void => {
    const text = format(next);
    if (text === lastText) {
      // Same serialized value as the last write: leave the DOM alone.
      return;
    }
    lastText = text;
    writeStyle(element, property, text);
  };

  const flush: FrameTask = (): boolean => {
    if (!active || !hasPending) {
      scheduled = false;
      return false;
    }
    hasPending = false;
    apply(pending);
    // Keep the slot for one more frame. The scheduler defers tasks registered
    // during a frame to the next one, so re-scheduling per change would write
    // only every other frame; holding the slot keeps a driven value at full
    // frame rate. The task releases itself on the first quiet frame.
    return true;
  };

  const onChange = (next: number | string): void => {
    if (!active) {
      return;
    }
    pending = next;
    hasPending = true;
    if (!scheduled) {
      scheduled = true;
      scheduler.schedule(flush, "render");
    }
  };

  // Initial state: the element must already show the value it was bound to.
  apply(value.get());
  const unsubscribe = value.subscribe(onChange);

  return (): void => {
    if (!active) {
      return;
    }
    active = false;
    hasPending = false;
    unsubscribe();
    if (scheduled) {
      scheduler.cancel(flush);
      scheduled = false;
    }
  };
};
