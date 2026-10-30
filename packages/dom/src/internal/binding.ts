/**
 * The machinery every DOM binding shares (task cards M1-10, M4-01).
 *
 * One implementation means `bindStyle`, `bindAttribute` and `bindTransform`
 * cannot drift apart on the three things that matter:
 *
 * 1. the value at bind time is written synchronously, so the element matches
 *    its value on the first paint (no first-frame flash);
 * 2. later changes are coalesced into the scheduler's `render` phase — any
 *    number of changes before a frame produce exactly one write;
 * 3. a write whose serialized text is unchanged is skipped, and unbinding
 *    cancels a pending write.
 *
 * The flush task deliberately holds its render slot and releases it on the
 * first quiet frame. A per-change one-shot task would write only every other
 * frame: the scheduler defers tasks registered during a frame to the next one.
 */

import { getDefaultScheduler } from "@fluxionkine/core";
import type { FrameTask, MotionValue, Scheduler } from "@fluxionkine/core";
import type { Unbind } from "../types";

export interface CoalescingOptions {
  /** Appended to numeric values; strings are written verbatim. */
  readonly unit?: string;
  /** Frame source for the batched write. Defaults to the global scheduler. */
  readonly scheduler?: Scheduler;
}

/**
 * Bind `value` to a text sink, coalescing frame-driven writes.
 *
 * Returns an idempotent unbind that unsubscribes and cancels a pending write.
 */
export function createCoalescedBinding<T extends number | string>(
  value: MotionValue<T>,
  writeText: (text: string) => void,
  options?: CoalescingOptions,
): Unbind {
  const scheduler: Scheduler = options?.scheduler ?? getDefaultScheduler();
  const unit: string = options?.unit ?? "";

  let active = true;
  let scheduled = false;
  let hasPending = false;
  let pending: T = value.get();
  let lastText: string | null = null;

  const format = (next: T): string => (typeof next === "number" ? `${next}${unit}` : next);

  const apply = (next: T): void => {
    const text = format(next);
    if (text === lastText) {
      return;
    }
    lastText = text;
    writeText(text);
  };

  const flush: FrameTask = (): boolean => {
    if (!active || !hasPending) {
      scheduled = false;
      return false;
    }
    hasPending = false;
    apply(pending);
    return true;
  };

  const onChange = (next: T): void => {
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
}
