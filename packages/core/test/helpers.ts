/**
 * Shared test utilities. Not a test file (vitest only collects `*.test.ts`).
 */

import type { ManualScheduler } from "../src/scheduler/manual";

export const FRAME_MS = 16;

/** Advance a manual scheduler `frames` times, one frame per call. */
export function advanceFrames(
  scheduler: ManualScheduler,
  frames: number,
  ms: number = FRAME_MS,
): void {
  for (let index = 0; index < frames; index += 1) {
    scheduler.advance(ms);
  }
}

export interface FakeAnimationFrame {
  /** Number of `requestAnimationFrame` calls so far. */
  readonly requests: number;
  /** Number of `cancelAnimationFrame` calls so far. */
  readonly cancels: number;
  /** Is a frame callback queued? */
  readonly pending: boolean;
  /** Invoke the queued callback (one-shot, like a real frame). */
  run(time: number): void;
  /** Put the real (or absent) globals back. */
  restore(): void;
}

interface AnimationFrameGlobals {
  requestAnimationFrame?: (callback: (time: number) => void) => number;
  cancelAnimationFrame?: (handle: number) => void;
}

/**
 * Install a deterministic `requestAnimationFrame` on `globalThis`.
 *
 * `BrowserScheduler` resolves the host lazily on every request, so a fake can be
 * installed at any point before the first `schedule()`.
 */
export function installFakeAnimationFrame(): FakeAnimationFrame {
  const host = globalThis as unknown as AnimationFrameGlobals;
  const originalRequest = host.requestAnimationFrame;
  const originalCancel = host.cancelAnimationFrame;
  let queued: ((time: number) => void) | null = null;
  let requests = 0;
  let cancels = 0;

  host.requestAnimationFrame = (callback: (time: number) => void): number => {
    requests += 1;
    queued = callback;
    return requests;
  };
  host.cancelAnimationFrame = (): void => {
    cancels += 1;
    queued = null;
  };

  return {
    get requests(): number {
      return requests;
    },
    get cancels(): number {
      return cancels;
    },
    get pending(): boolean {
      return queued !== null;
    },
    run(time: number): void {
      const callback = queued;
      queued = null;
      callback?.(time);
    },
    restore(): void {
      if (originalRequest === undefined) {
        delete host.requestAnimationFrame;
      } else {
        host.requestAnimationFrame = originalRequest;
      }
      if (originalCancel === undefined) {
        delete host.cancelAnimationFrame;
      } else {
        host.cancelAnimationFrame = originalCancel;
      }
    },
  };
}
