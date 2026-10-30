/**
 * Shared frame loop for `ManualScheduler` and `BrowserScheduler` (ADR-006).
 *
 * Contract implemented here, once:
 * - two phases per frame, every `update` before any `render`;
 * - insertion order within a phase;
 * - tasks registered during a frame run on the *next* frame (ADR-006 §3);
 * - a task returning `false` is removed after the frame (ADR-006 §4);
 * - `cancel()` during a frame is safe, and a cancellation never leaks into the
 *   next frame (ADR-006 §4);
 * - scheduling the same task twice still runs it once per frame (ADR-006 §4);
 * - `delta` is clamped to `MAX_FRAME_DELTA`; the first frame reports `0`
 *   (ADR-006 §5). `time` keeps the real timestamp.
 *
 * Subclasses own the clock source: `ManualScheduler.advance()` and
 * `BrowserScheduler`'s `requestAnimationFrame` callback both call `runFrame`.
 */

import type { FrameInfo, FramePhase, FrameTask, Scheduler } from "../types";

/** Hard ceiling for one frame's delta in milliseconds (ADR-006 §5). */
export const MAX_FRAME_DELTA: number = 40;

interface TaskEntry {
  readonly task: FrameTask;
  readonly phase: FramePhase;
  cancelled: boolean;
}

export abstract class SchedulerBase implements Scheduler {
  /** Registered tasks for the frame in progress or the next one. */
  readonly #active: TaskEntry[] = [];
  /** Tasks registered during a frame: they run next frame (ADR-006 §3). */
  readonly #pending: TaskEntry[] = [];
  /** De-dupe map: one entry per task function (ADR-006 §4). */
  readonly #byTask = new Map<FrameTask, TaskEntry>();

  #time = 0;
  #lastFrameTime: number | null = null;
  #inFrame = false;

  /** Frame timestamp of the last executed frame, in milliseconds. */
  get time(): number {
    return this.#time;
  }

  schedule(task: FrameTask, phase: FramePhase = "update"): void {
    const existing = this.#byTask.get(task);
    if (existing !== undefined && !existing.cancelled) {
      return;
    }
    const entry: TaskEntry = { task, phase, cancelled: false };
    this.#byTask.set(task, entry);
    if (this.#inFrame) {
      this.#pending.push(entry);
      return;
    }
    this.#active.push(entry);
    this.onFrameRequested();
  }

  cancel(task: FrameTask): void {
    const entry = this.#byTask.get(task);
    if (entry === undefined) {
      return;
    }
    entry.cancelled = true;
    this.#byTask.delete(task);
    if (this.#inFrame) {
      // Pruned when the frame ends; not executed in the remaining phases.
      return;
    }
    this.#prune();
    if (!this.#hasActiveTasks()) {
      this.onIdle();
    }
  }

  /** Ask the clock source for the next frame. No-op while one is pending. */
  protected abstract onFrameRequested(): void;

  /** Release whatever the clock source holds once no task is left. */
  protected abstract onIdle(): void;

  /**
   * Execute one frame at `time` (milliseconds, monotonic).
   *
   * Called by subclasses only; `time` comes from their clock.
   */
  protected runFrame(time: number): void {
    const previous = this.#lastFrameTime;
    const delta =
      previous === null ? 0 : Math.min(Math.max(time - previous, 0), MAX_FRAME_DELTA);
    this.#lastFrameTime = time;
    this.#time = time;

    const frame: FrameInfo = { time, delta };
    // Entries added during this frame go to #pending, so this bound is stable
    // for both phases (ADR-006 §3).
    const limit = this.#active.length;
    this.#inFrame = true;
    try {
      this.#runPhase("update", frame, limit);
      this.#runPhase("render", frame, limit);
    } finally {
      this.#inFrame = false;
      for (let index = 0; index < this.#pending.length; index += 1) {
        const entry = this.#pending[index];
        if (entry !== undefined && !entry.cancelled) {
          this.#active.push(entry);
        }
      }
      this.#pending.length = 0;
      this.#prune();
      if (this.#hasActiveTasks()) {
        this.onFrameRequested();
      } else {
        this.onIdle();
      }
    }
  }

  #runPhase(phase: FramePhase, frame: FrameInfo, limit: number): void {
    for (let index = 0; index < limit; index += 1) {
      const entry = this.#active[index];
      if (entry === undefined || entry.cancelled || entry.phase !== phase) {
        continue;
      }
      let keep: boolean | void;
      try {
        keep = entry.task(frame);
      } catch (error) {
        this.#remove(entry);
        throw error;
      }
      if (keep === false) {
        this.#remove(entry);
      }
    }
  }

  #remove(entry: TaskEntry): void {
    entry.cancelled = true;
    // A cancelled task may already have been re-scheduled during this frame;
    // only forget the map slot if it still points at this entry.
    if (this.#byTask.get(entry.task) === entry) {
      this.#byTask.delete(entry.task);
    }
  }

  /** Drop cancelled entries in place, preserving insertion order. */
  #prune(): void {
    let write = 0;
    for (let read = 0; read < this.#active.length; read += 1) {
      const entry = this.#active[read];
      if (entry === undefined || entry.cancelled) {
        continue;
      }
      this.#active[write] = entry;
      write += 1;
    }
    this.#active.length = write;
  }

  #hasActiveTasks(): boolean {
    for (let index = 0; index < this.#active.length; index += 1) {
      const entry = this.#active[index];
      if (entry !== undefined && !entry.cancelled) {
        return true;
      }
    }
    return false;
  }
}
