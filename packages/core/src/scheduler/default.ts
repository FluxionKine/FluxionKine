/**
 * Process-wide default scheduler (ADR-006 §1, task card M1-01).
 *
 * One lazy singleton so every driver that does not receive `options.scheduler`
 * shares the same RAF loop. `ManualScheduler` is injected per driver in tests.
 */

import type { Scheduler } from "../types";
import { BrowserScheduler } from "./browser";

let defaultScheduler: BrowserScheduler | null = null;

/** The shared `BrowserScheduler` instance, created on first use. */
export function getDefaultScheduler(): Scheduler {
  if (defaultScheduler === null) {
    defaultScheduler = new BrowserScheduler();
  }
  return defaultScheduler;
}
