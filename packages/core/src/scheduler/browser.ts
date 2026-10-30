/**
 * `requestAnimationFrame`-driven scheduler (ADR-006 §1, §6).
 *
 * `requestAnimationFrame` is reached through `globalThis` and typed locally, so
 * core compiles without `lib.dom` and never touches `window` / `document` at
 * module load. Importing this module in Node, Bun or a worker is safe; the
 * error only surfaces if a driver is actually scheduled there with no
 * scheduler injected.
 *
 * When the last task disappears the pending frame is cancelled: an idle engine
 * does not wake up (ADR-006 §6).
 */

import { AnimationFrameUnavailableError } from "../internal/errors";
import { SchedulerBase } from "./base";

/** Minimal local view of the browser frame API. Deliberately not `lib.dom`. */
interface AnimationFrameHost {
  requestAnimationFrame?: (callback: (time: number) => void) => number;
  cancelAnimationFrame?: (handle: number) => void;
}

export class BrowserScheduler extends SchedulerBase {
  #handle: number | null = null;

  protected override onFrameRequested(): void {
    if (this.#handle !== null) {
      return;
    }
    const host = globalThis as unknown as AnimationFrameHost;
    const request = host.requestAnimationFrame;
    if (request === undefined) {
      throw new AnimationFrameUnavailableError();
    }
    // `call` with the host keeps the browser's required `this` binding.
    this.#handle = request.call(host, this.#tick);
  }

  protected override onIdle(): void {
    if (this.#handle === null) {
      return;
    }
    const host = globalThis as unknown as AnimationFrameHost;
    host.cancelAnimationFrame?.call(host, this.#handle);
    this.#handle = null;
  }

  readonly #tick = (time: number): void => {
    this.#handle = null;
    this.runFrame(time);
  };
}
