/**
 * Typed errors used by the engine.
 *
 * They are intentionally not re-exported from `index.ts`: v0.1's public surface
 * is fixed by task card M1-09. Tests import them from here directly.
 */

/** A driver, solver, plan or scheduler received an unusable parameter. */
export class MotionParameterError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = "MotionParameterError";
  }
}

/**
 * A plan was sampled with `NaN` or `±Infinity`.
 *
 * ADR-002 leaves non-finite progress unspecified and allows development builds
 * to throw. Production builds return `NaN` instead (see `internal/env.ts`).
 */
export class NonFiniteProgressError extends RangeError {
  constructor(t: number) {
    super(`MotionPlan.sample received a non-finite progress value: ${String(t)}`);
    this.name = "NonFiniteProgressError";
  }
}

/**
 * A scheduler wanted a frame but `globalThis.requestAnimationFrame` is missing
 * (Node, workers without rAF). Thrown when a driver is actually scheduled, never
 * at module load, so importing core stays SSR-safe (ADR-006 §1).
 */
export class AnimationFrameUnavailableError extends Error {
  constructor() {
    super(
      "BrowserScheduler requires globalThis.requestAnimationFrame. " +
        "Inject a ManualScheduler (or another Scheduler) outside the browser.",
    );
    this.name = "AnimationFrameUnavailableError";
  }
}
