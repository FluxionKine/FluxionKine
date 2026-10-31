/**
 * Demo B — colour plan (task card M4-05).
 *
 * Data path:
 *   tween → MotionValue<number> (progress) → createColorPlan → bind →
 *   MotionValue<string> (colour) → bindStyle(backgroundColor)
 *
 * The plan is built once. Clicking the swatch tweens the progress between 0 and
 * 1; clicking mid-flight starts a new tween from the current progress, so the
 * colour reverses smoothly instead of snapping.
 */

import type { MotionDriver } from "@fluxionkine/core";
import { bind, getDefaultScheduler, motionValue, tween } from "@fluxionkine/core";
// Colour parsing ships on its own subpath so the base bundle does not pay for it
// (ADR-012).
import { createColorPlan } from "@fluxionkine/core/color";
import { bindStyle } from "@fluxionkine/dom";
import { createReadout, prefersReducedMotion, query } from "../shared/demo";

/** The two hand-written endpoints. This is the only panel with a second hue. */
const FROM = "#e8b04b";
const TO = "#3e8e7e";
const DURATION = 520;

export function mountDemoB(): void {
  const trigger = query<HTMLButtonElement>("#color-trigger");
  const swatch = query<HTMLElement>("#color-swatch");
  const caption = query<HTMLElement>("#color-caption");
  const progressOut = query<HTMLElement>("#color-progress");
  const valueOut = query<HTMLElement>("#color-value");
  const driverOut = query<HTMLElement>("#color-driver");
  const reset = query<HTMLButtonElement>("#color-reset");

  const scheduler = getDefaultScheduler();
  const progress = motionValue(0);
  const color = motionValue(FROM);
  const plan = createColorPlan(FROM, TO);

  // A plan's output reaches the DOM through a MotionValue the caller owns.
  bind(progress, plan, (next: string): void => color.set(next));
  bindStyle(swatch, "backgroundColor", color);

  let driver: MotionDriver | null = null;
  let atEnd = false;

  const requestReadout = createReadout(scheduler, (): void => {
    const value = progress.get();
    progressOut.textContent = value.toFixed(3);
    valueOut.textContent = color.get();
    caption.textContent = value < 0.5 ? "AMBER" : "TEAL";
    const running = driver !== null && driver.isRunning();
    driverOut.textContent = running ? "TWEEN" : "IDLE";
    driverOut.classList.toggle("is-idle", !running);
  });

  function moveTo(next: number): void {
    if (prefersReducedMotion()) {
      driver = null;
      progress.set(next);
    } else {
      driver = tween(progress, next, {
        duration: DURATION,
        onComplete: (): void => {
          driver = null;
          requestReadout();
        },
      });
    }
    requestReadout();
  }

  progress.subscribe(requestReadout);

  trigger.addEventListener("click", (): void => {
    atEnd = !atEnd;
    moveTo(atEnd ? 1 : 0);
  });

  reset.addEventListener("click", (): void => {
    atEnd = false;
    driver = null;
    progress.set(0);
    requestReadout();
  });

  requestReadout();
}
