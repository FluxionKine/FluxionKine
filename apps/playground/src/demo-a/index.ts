import type { MotionDriver, SpringOptions } from "@fluxionkine/core";
import { getDefaultScheduler, motionValue, spring } from "@fluxionkine/core";
import { bindStyle } from "@fluxionkine/dom";

/**
 * Demo A — spring handoff (task card M1-11).
 *
 * Data path: `spring -> MotionValue<number> -> bindStyle(dot, "left")`.
 * A click retargets the dot to the far end. A click mid-flight starts a new
 * spring, which core's ownership registry hands the current velocity to
 * (ADR-003), so the motion bends instead of restarting.
 */

const SPRING: SpringOptions = { stiffness: 170, damping: 26, mass: 1 };
const FALLBACK_DOT_SIZE = 18;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

interface DemoElements {
  readonly track: HTMLButtonElement;
  readonly dot: HTMLElement;
  readonly tickLeft: HTMLElement;
  readonly tickRight: HTMLElement;
  readonly value: HTMLElement;
  readonly target: HTMLElement;
  readonly driver: HTMLElement;
  readonly reset: HTMLButtonElement;
  readonly status: HTMLElement;
}

function query<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`Demo A markup is missing ${selector}`);
  }
  return element;
}

function resolveElements(): DemoElements {
  return {
    track: query<HTMLButtonElement>("#track"),
    dot: query<HTMLElement>("#dot"),
    tickLeft: query<HTMLElement>("#tick-left"),
    tickRight: query<HTMLElement>("#tick-right"),
    value: query<HTMLElement>("#readout-value"),
    target: query<HTMLElement>("#readout-target"),
    driver: query<HTMLElement>("#readout-driver"),
    reset: query<HTMLButtonElement>("#reset"),
    status: query<HTMLElement>("#status"),
  };
}

export function mountDemoA(): void {
  const elements = resolveElements();
  const scheduler = getDefaultScheduler();
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  const position = motionValue(0);

  let dotSize = FALLBACK_DOT_SIZE;
  let travel = 0;
  let atEnd = false;
  let target = 0;
  let driver: MotionDriver | null = null;
  let readoutDirty = false;
  let readoutScheduled = false;

  function renderReadout(): void {
    const running = driver !== null && driver.isRunning();
    elements.value.textContent = position.get().toFixed(1);
    elements.target.textContent = target.toFixed(1);
    elements.driver.textContent = running ? "SPRING" : "IDLE";
    elements.driver.classList.toggle("is-idle", !running);
    elements.tickLeft.classList.toggle("is-target", target === 0);
    elements.tickRight.classList.toggle("is-target", target > 0);
  }

  const flushReadout = (): boolean => {
    if (!readoutDirty) {
      readoutScheduled = false;
      return false;
    }
    readoutDirty = false;
    renderReadout();
    // Same slot strategy as `bindStyle`: stay registered for the next frame so
    // the numbers track the dot at the full frame rate, then release.
    return true;
  };

  /** Readouts are updated in the render phase, next to the bound style write. */
  function scheduleReadout(): void {
    readoutDirty = true;
    if (readoutScheduled) {
      return;
    }
    readoutScheduled = true;
    scheduler.schedule(flushReadout, "render");
  }

  function announce(message: string): void {
    elements.status.textContent = message;
  }

  function complete(): void {
    driver = null;
    scheduleReadout();
    announce(atEnd ? "Dot settled at end B." : "Dot settled at end A.");
  }

  function moveTo(next: number): void {
    target = next;
    if (reducedMotion.matches) {
      // No animation: writing the value also stops any running driver (ADR-003).
      driver = null;
      position.set(next);
      announce(atEnd ? "Dot set to end B." : "Dot set to end A.");
      scheduleReadout();
    } else {
      // Do not schedule the readout here: the first value change does it, in the
      // same frame as the bound style write, so numbers and dot never disagree.
      driver = spring(position, next, { ...SPRING, onComplete: complete });
    }
  }

  function measure(): void {
    dotSize = elements.dot.offsetWidth || FALLBACK_DOT_SIZE;
    travel = Math.max(0, elements.track.clientWidth - dotSize);
    target = atEnd ? travel : 0;
    if (driver !== null) {
      // Retarget on resize; the new spring inherits the current velocity.
      driver = spring(position, target, { ...SPRING, onComplete: complete });
    } else {
      position.set(target);
    }
    scheduleReadout();
  }

  function toggle(): void {
    atEnd = !atEnd;
    moveTo(atEnd ? travel : 0);
  }

  function reset(): void {
    atEnd = false;
    driver = null;
    target = 0;
    // A user write stops the active driver, even when the value is unchanged.
    position.set(0);
    scheduleReadout();
    announce("Dot reset to end A.");
  }

  bindStyle(elements.dot, "left", position, { unit: "px" });
  position.subscribe(scheduleReadout);

  elements.track.addEventListener("click", toggle);
  elements.reset.addEventListener("click", reset);

  const resizeObserver = new ResizeObserver(measure);
  resizeObserver.observe(elements.track);

  measure();
  renderReadout();
}
