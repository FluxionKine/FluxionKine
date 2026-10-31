/**
 * Public type contracts for `@fluxionkine/core`.
 *
 * These declarations live here, not in `index.ts`, because implementation
 * modules must import them without creating an `index -> module -> index` cycle
 * (`no-circular` in `.dependency-cruiser.cjs`, ADR-004). `index.ts` re-exports
 * every one of them, so the public API is unchanged.
 *
 * Time and values only. No DOM, no framework.
 */

// ── MotionValue ─────────────────────────────────────────────────────────────

/**
 * A value that can change over time and notify subscribers.
 *
 * - Notification is synchronous.
 * - Setting a value that is `Object.is`-equal to the current one does not notify.
 * - User-initiated `set()` stops the value's active driver (ADR-003).
 */
export interface MotionValue<T> {
  get(): T;
  set(value: T): void;
  subscribe(listener: (value: T) => void): () => void;
  /**
   * Instantaneous velocity of the value in units per second, as reported by the
   * active driver on its last write.
   *
   * `0` for non-numeric values, for values that were never driven, and after a
   * user `set()` (a user write wins and stops the driver; ADR-003). The last
   * velocity is retained when a driver stops on its own.
   */
  getVelocity(): number;
}

// ── Plans ───────────────────────────────────────────────────────────────────

/**
 * Maps progress to an output state. Owns no time, scheduler or renderer.
 *
 * `sample` MUST accept any finite `t`, including values outside [0, 1]
 * produced by spring overshoot (ADR-002).
 */
export interface MotionPlan<T> {
  sample(t: number): T;
  /**
   * Allocation-free variant of `sample`: writes the result into the
   * caller-owned `out` and returns it, so a per-frame loop can reuse one object.
   * Only plans whose output is a mutable record implement it; use
   * `sampleInto(plan, t, out)` to call it with a `sample` fallback.
   */
  sampleInto?(t: number, out: T): T;
}

// ── Transform plans ─────────────────────────────────────────────────────────

/** 2D transform parameters. `rotate` is in degrees; `scale` is unitless. */
export interface Transform2D {
  x: number;
  y: number;
  rotate: number;
  scale: number;
}

// ── Scheduler ───────────────────────────────────────────────────────────────

/** Frame phases, executed in order every frame. */
export type FramePhase = "update" | "render";

export interface FrameInfo {
  /** Timestamp of the current frame in milliseconds. */
  readonly time: number;
  /**
   * Time since the previous frame in milliseconds, clamped to
   * `MAX_FRAME_DELTA` (40 ms). The first frame reports `0` (ADR-006 §5).
   */
  readonly delta: number;
}

/** Return `false` to unschedule the task after this frame. */
export type FrameTask = (frame: FrameInfo) => boolean | void;

/** Single frame loop shared by every driver and binding. */
export interface Scheduler {
  schedule(task: FrameTask, phase?: FramePhase): void;
  cancel(task: FrameTask): void;
}

// ── Drivers ─────────────────────────────────────────────────────────────────

/** Moves a `MotionValue<number>` over time. Never animates non-numbers (ADR-001). */
export interface MotionDriver {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

export interface DriverOptions {
  /** Defaults to the global browser scheduler. Inject a manual one in tests. */
  scheduler?: Scheduler;
  /**
   * Called once when the driver settles on its target. `stop()` and being
   * interrupted by another driver do not call it.
   */
  onComplete?: () => void;
}

export interface SpringOptions extends DriverOptions {
  stiffness?: number;
  damping?: number;
  mass?: number;
  /** Settles when |velocity| falls below this (units / s). */
  restSpeed?: number;
  /** Settles when |target - value| falls below this. */
  restDelta?: number;
}

export type NamedEasing = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out";
export type EasingFunction = (t: number) => number;

export interface TweenOptions extends DriverOptions {
  /** Milliseconds. */
  duration?: number;
  easing?: NamedEasing | EasingFunction;
}
