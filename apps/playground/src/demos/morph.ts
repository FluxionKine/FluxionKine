/**
 * Demo D — path morph (task card M4-07).
 *
 * Data path:
 *   spring → MotionValue<number> (progress) → createMorphPlan → bind →
 *   MotionValue<string> (path data) → bindAttribute(path, "d")
 *
 * Both icons are original work drawn on our own 24×24 grid — see
 * `src/icons/PROVENANCE.md`. The plan is built once; the per-frame work is
 * interpolating 3 and 2 sampled contours and serialising them (ADR-009).
 */

import type { MotionDriver } from "@fluxionkine/core";
import { bind, getDefaultScheduler, motionValue, spring } from "@fluxionkine/core";
import { bindAttribute } from "@fluxionkine/dom";
import { createMorphPlan } from "@fluxionkine/morph";
import menuSvg from "../icons/menu.svg?raw";
import closeSvg from "../icons/close.svg?raw";
import { createReadout, pathDataFromSvg, prefersReducedMotion, query } from "../shared/demo";

const SPRING = { stiffness: 170, damping: 26, mass: 1 };
const SAMPLES = 64;

export function mountDemoD(): void {
  const trigger = query<HTMLButtonElement>("#morph-trigger");
  const path = query<SVGPathElement>("#morph-path");
  const progressOut = query<HTMLElement>("#morph-progress");
  const contoursOut = query<HTMLElement>("#morph-contours");
  const driverOut = query<HTMLElement>("#morph-driver");
  const reset = query<HTMLButtonElement>("#morph-reset");

  const scheduler = getDefaultScheduler();
  const menu = pathDataFromSvg(menuSvg);
  const close = pathDataFromSvg(closeSvg);

  const plan = createMorphPlan(menu, close, { samples: SAMPLES });
  const progress = motionValue(0);
  const data = motionValue(plan.sample(0));

  bind(progress, plan, (next: string): void => data.set(next));
  bindAttribute(path, "d", data);

  let driver: MotionDriver | null = null;
  let atEnd = false;

  const requestReadout = createReadout(scheduler, (): void => {
    progressOut.textContent = progress.get().toFixed(3);
    contoursOut.textContent = String((data.get().match(/M/g) ?? []).length);
    const running = driver !== null && driver.isRunning();
    driverOut.textContent = running ? "SPRING" : "IDLE";
    driverOut.classList.toggle("is-idle", !running);
  });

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

  progress.subscribe(requestReadout);

  trigger.addEventListener("click", (): void => moveTo(!atEnd));
  reset.addEventListener("click", (): void => {
    driver = null;
    atEnd = false;
    progress.set(0);
    requestReadout();
  });

  requestReadout();
}
