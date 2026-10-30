/**
 * Demo C — transform plan (task card M4-06).
 *
 * Data path:
 *   spring → MotionValue<number> (progress) → createTransformPlan →
 *   toCssTransform → MotionValue<string> → bindTransform
 *
 * translate, rotate and scale are driven by one progress value, so the three
 * components stay exactly in step. `scale` is clamped at >= 0 by the plan, which
 * is why the readout can never show a negative number.
 */

import type { MotionDriver, Transform2D } from "@fluxionkine/core";
import {
  bind,
  createTransformPlan,
  getDefaultScheduler,
  motionValue,
  spring,
  toCssTransform,
} from "@fluxionkine/core";
import { bindTransform } from "@fluxionkine/dom";
import { createReadout, prefersReducedMotion, query } from "../shared/demo";

const SPRING = { stiffness: 170, damping: 26, mass: 1 };
const BASE: Transform2D = { x: 0, y: 0, rotate: 0, scale: 1 };

export function mountDemoC(): void {
  const trigger = query<HTMLButtonElement>("#transform-trigger");
  const field = query<HTMLElement>("#transform-trigger");
  const chip = query<HTMLElement>("#transform-chip");
  const positionOut = query<HTMLElement>("#transform-position");
  const rotateOut = query<HTMLElement>("#transform-rotate");
  const scaleOut = query<HTMLElement>("#transform-scale");
  const reset = query<HTMLButtonElement>("#transform-reset");

  const scheduler = getDefaultScheduler();
  const progress = motionValue(0);
  const transform = motionValue(toCssTransform(BASE));

  let end: Transform2D = BASE;
  let plan = createTransformPlan(BASE, end);

  bindTransform(chip, transform);

  let driver: MotionDriver | null = null;
  let atEnd = false;

  const requestReadout = createReadout(scheduler, (): void => {
    const value = plan.sample(progress.get());
    positionOut.textContent = `${Math.round(value.x)}, ${Math.round(value.y)}`;
    rotateOut.textContent = Math.round(value.rotate).toString();
    scaleOut.textContent = value.scale.toFixed(3);
    const running = driver !== null && driver.isRunning();
    // Driver state lives in the fourth cell area on wide screens; keep the
    // readout honest by reflecting it on the trigger's aria-pressed instead.
    trigger.setAttribute("aria-pressed", String(atEnd));
    void running;
  });

  function measure(): void {
    const chipWidth = chip.offsetWidth || 56;
    // 96px of side margin keeps the rotated + scaled square inside the field.
    const travel = Math.max(0, field.clientWidth - chipWidth - 96);
    end = { x: travel, y: Math.min(36, travel * 0.28), rotate: 135, scale: 1.35 };
    plan = createTransformPlan(BASE, end);
    if (driver !== null) {
      driver = spring(progress, atEnd ? 1 : 0, { ...SPRING, onComplete: done });
    }
    requestReadout();
  }

  function done(): void {
    driver = null;
    requestReadout();
  }

  function moveTo(next: boolean): void {
    atEnd = next;
    const target = next ? 1 : 0;
    if (prefersReducedMotion()) {
      driver = null;
      progress.set(target);
    } else {
      driver = spring(progress, target, { ...SPRING, onComplete: done });
    }
    requestReadout();
  }

  progress.subscribe(() => {
    transform.set(toCssTransform(plan.sample(progress.get())));
    requestReadout();
  });

  trigger.addEventListener("click", (): void => moveTo(!atEnd));
  reset.addEventListener("click", (): void => {
    driver = null;
    progress.set(0);
    atEnd = false;
    requestReadout();
  });

  const resizeObserver = new ResizeObserver(measure);
  resizeObserver.observe(field);

  measure();
  requestReadout();
}
