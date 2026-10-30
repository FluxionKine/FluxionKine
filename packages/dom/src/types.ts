/**
 * Public type contracts for `@fluxionkine/dom`.
 *
 * They live in a leaf module so implementation modules can import them without
 * an `index -> module -> index` cycle (the same `no-circular` rule that shaped
 * `@fluxionkine/core`). `index.ts` re-exports all of them.
 */

import type { MotionValue, Scheduler } from "@fluxionkine/core";

/** Stops the binding. Idempotent. */
export type Unbind = () => void;

export interface BindStyleOptions {
  /**
   * Appended to numeric values: `10` with `unit: "px"` writes `"10px"`.
   * Strings are written verbatim, so `unit` never touches them.
   */
  unit?: string;
  /**
   * Frame source for the batched write. Defaults to core's
   * `getDefaultScheduler()`; tests inject a `ManualScheduler`.
   */
  scheduler?: Scheduler;
}

/** Same options as `bindStyle`, minus the unit (attributes carry no unit). */
export interface BindAttributeOptions {
  /**
   * Frame source for the batched write. Defaults to core's
   * `getDefaultScheduler()`; tests inject a `ManualScheduler`.
   */
  scheduler?: Scheduler;
}

/** `bindTransform` writes a CSS transform string, so there is no unit either. */
export type BindTransformOptions = BindAttributeOptions;

/**
 * Write a motion value into one CSS property.
 *
 * Frame-driven changes are coalesced into the scheduler's `render` phase;
 * changes that land before a frame produce exactly one DOM write.
 */
export type BindStyle = (
  element: HTMLElement | SVGElement,
  property: string,
  value: MotionValue<number | string>,
  options?: BindStyleOptions,
) => Unbind;

/** Write a motion value into an attribute (`d`, `cx`, `aria-valuenow`, …). */
export type BindAttribute = (
  element: Element,
  name: string,
  value: MotionValue<number | string>,
  options?: BindAttributeOptions,
) => Unbind;

/**
 * Write a CSS transform string into `style.transform`.
 *
 * Compose plans into it rather than deriving a value: see the composition note
 * in ARCHITECTURE.md ("Composition, not computed values").
 */
export type BindTransform = (
  element: HTMLElement | SVGElement,
  value: MotionValue<string>,
  options?: BindTransformOptions,
) => Unbind;
