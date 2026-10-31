/**
 * Demo D — path morph (task card M4-07, extended for v0.2 items 2 and 5).
 *
 * Data path:
 *   spring → MotionValue<number> (progress) → createMorphPlan → bind →
 *   MotionValue<string> (path data) → bindAttribute(path, "d")
 *
 * Both icons come from `@fluxionkine/icons`, the single source of truth since
 * the migration (ADR-014). They are original work drawn on our own 24×24 grid —
 * see `packages/icons/PROVENANCE.md`. The plan is built once per mode;
 * switching sampling or output rebuilds it (which is why the LRU cache is keyed
 * on both options) and re-binds, so the current progress is applied immediately.
 *
 * Since ADR-015 the plan also carries the pair's declared correspondence table,
 * so ☰ → ✕ collapses the **middle** bar (the design intent) instead of the
 * bottom one the automatic matcher used to pick.
 */

import type { MotionDriver } from "@fluxionkine/core";
import { bind, getDefaultScheduler, motionValue, spring } from "@fluxionkine/core";
import { bindAttribute } from "@fluxionkine/dom";
import { iconById, morphPairBetween, pathDataOf } from "@fluxionkine/icons";
import { createMorphPlan } from "@fluxionkine/morph";
import type { MorphOptions } from "@fluxionkine/morph";
import { createReadout, prefersReducedMotion, query } from "../shared/demo";

const SPRING = { stiffness: 170, damping: 26, mass: 1 };
const SAMPLES = 64;

type Sampling = "fixed" | "adaptive";
type Output = "polyline" | "bezier";

/** Path data for one registered icon, failing loudly if the id is unknown. */
function pathDataFor(id: string): string {
  const icon = iconById(id);
  if (icon === undefined) {
    throw new Error(`@fluxionkine/icons has no icon "${id}"`);
  }
  return pathDataOf(icon);
}

export function mountDemoD(): void {
  const trigger = query<HTMLButtonElement>("#morph-trigger");
  const path = query<SVGPathElement>("#morph-path");
  const progressOut = query<HTMLElement>("#morph-progress");
  const contoursOut = query<HTMLElement>("#morph-contours");
  const driverOut = query<HTMLElement>("#morph-driver");
  const reset = query<HTMLButtonElement>("#morph-reset");
  const samplingButton = query<HTMLButtonElement>("#morph-sampling");
  const outputButton = query<HTMLButtonElement>("#morph-output");

  const scheduler = getDefaultScheduler();
  const menu = pathDataFor("menu");
  const close = pathDataFor("close");
  const declared = morphPairBetween("menu", "close")?.contourMap;

  let sampling: Sampling = "fixed";
  let output: Output = "polyline";
  const options = (): MorphOptions => ({
    samples: SAMPLES,
    sampling,
    output,
    ...(declared === undefined ? {} : { correspondence: declared }),
  });
  let plan = createMorphPlan(menu, close, options());

  const progress = motionValue(0);
  const data = motionValue(plan.sample(0));
  const sink = (next: string): void => data.set(next);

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

  /** Rebuild the plan for the current mode and re-apply the current progress. */
  function rebuild(): void {
    plan = createMorphPlan(menu, close, options());
    // `bind` calls the sink immediately, so the mark reflects the new mode
    // without waiting for the next frame.
    bind(progress, plan, sink);
    samplingButton.textContent = `Sampling: ${sampling}`;
    samplingButton.setAttribute("aria-pressed", String(sampling === "adaptive"));
    outputButton.textContent = `Output: ${output}`;
    outputButton.setAttribute("aria-pressed", String(output === "bezier"));
    requestReadout();
  }

  bind(progress, plan, sink);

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

  samplingButton.addEventListener("click", (): void => {
    sampling = sampling === "fixed" ? "adaptive" : "fixed";
    rebuild();
  });

  outputButton.addEventListener("click", (): void => {
    output = output === "polyline" ? "bezier" : "polyline";
    rebuild();
  });

  reset.addEventListener("click", (): void => {
    driver = null;
    atEnd = false;
    progress.set(0);
    requestReadout();
  });

  rebuild();
  requestReadout();
}
