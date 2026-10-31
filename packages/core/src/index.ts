/**
 * @fluxionkine/core — public API.
 *
 * Time and values only. No DOM, no framework. See ARCHITECTURE.md and
 * docs/adr/001..008.
 *
 * The type contracts live in `./types` rather than in this file: implementation
 * modules must import them, and importing them from here would create
 * `index -> module -> index` cycles, which `no-circular` in
 * `.dependency-cruiser.cjs` rejects (ADR-004). They are all re-exported below,
 * so the published surface is unchanged.
 */

// ── Types ───────────────────────────────────────────────────────────────────

export type {
  DriverOptions,
  EasingFunction,
  FrameInfo,
  FramePhase,
  FrameTask,
  MotionDriver,
  MotionPlan,
  MotionValue,
  NamedEasing,
  Scheduler,
  SpringOptions,
  Transform2D,
  TweenOptions,
} from "./types";

// ── Values ──────────────────────────────────────────────────────────────────

/** One-way transform subscription; no cached value, no derived MotionValue. */
export { bind } from "./bind";
/** Analytic spring driver (ADR-007). */
export { spring } from "./drivers/spring";
/** Duration + easing driver (ADR-008). */
export { tween } from "./drivers/tween";
/** Linear `progress -> number` plan that accepts any finite progress (ADR-002). */
export { createNumberPlan } from "./plans/number";
/** Allocation-free sampling helper for plans with `sampleInto` (v0.2). */
export { sampleInto } from "./plans/sample-into";
/** Per-component 2D transform plan and CSS serializer (ADR-002, M3-06). */
export { createTransformPlan, toCssTransform } from "./plans/transform";
/** The shared `requestAnimationFrame` scheduler. */
export { BrowserScheduler } from "./scheduler/browser";
export { getDefaultScheduler } from "./scheduler/default";
/** Deterministic scheduler for tests: `advance(ms)` drives the frames. */
export { ManualScheduler } from "./scheduler/manual";
/** A value with synchronous `Object.is`-deduped notification. */
export { motionValue } from "./value/motion-value";
