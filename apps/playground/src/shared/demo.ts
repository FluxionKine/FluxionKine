/**
 * Small helpers shared by the demo panels.
 *
 * The readout trick matters for honesty: numbers are written in the
 * scheduler's `render` phase, in the same frame as the bound property, so a
 * readout can never disagree with what the DOM shows.
 */

import type { FrameTask, Scheduler } from "@fluxionkine/core";

/** The media query every demo respects (task cards M1-11, M4-07). */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Coalesce `render` calls into the scheduler's render phase.
 *
 * Returns a `request()` function: call it whenever the underlying value may
 * have changed. Like the DOM bindings, the flush task holds its slot for the
 * frame after a change and releases on the first quiet frame, so the readout
 * tracks a driver at full frame rate.
 */
export function createReadout(scheduler: Scheduler, render: () => void): () => void {
  let dirty = false;
  let scheduled = false;

  const flush: FrameTask = (): boolean => {
    if (!dirty) {
      scheduled = false;
      return false;
    }
    dirty = false;
    render();
    return true;
  };

  return (): void => {
    dirty = true;
    if (scheduled) {
      return;
    }
    scheduled = true;
    scheduler.schedule(flush, "render");
  };
}

/** Query an element, failing loudly when the markup and the module disagree. */
export function query<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`Playground markup is missing ${selector}`);
  }
  return element;
}

/** Extract the `d` attribute from an SVG file imported with `?raw`. */
export function pathDataFromSvg(svg: string): string {
  const match = /<path[^>]*\sd="([^"]+)"/.exec(svg);
  if (match === null || match[1] === undefined) {
    throw new Error("SVG has no <path d=...> to take geometry from");
  }
  return match[1];
}
