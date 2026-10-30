/**
 * @fluxionkine/core — public contracts.
 *
 * Time and values only. No DOM, no framework. See ARCHITECTURE.md and
 * docs/adr/001..004. Implementations land in milestone M1.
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
}

// ── Scheduler ───────────────────────────────────────────────────────────────

/** Frame phases, executed in order every frame. */
export type FramePhase = "update" | "render";

export interface FrameInfo {
  /** Timestamp of the current frame in milliseconds. */
  readonly time: number;
  /** Clamped time since the previous frame in milliseconds. */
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
