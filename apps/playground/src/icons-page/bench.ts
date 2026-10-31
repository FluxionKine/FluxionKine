/**
 * Morph bench — the real engine on a leash.
 *
 * Data path, identical to Demo D:
 *   spring → MotionValue<number> (progress) → createMorphPlan → bind →
 *   MotionValue<string> → bindAttribute(path, "d")
 *
 * The four modes are the two sampling strategies crossed with the two output
 * serializers; rebuilding the plan re-binds so the current t applies at once.
 * The three strip thumbnails are sampled from the same plan at fixed stops.
 *
 * Since ADR-015 the plan can also take the pair's declared correspondence table,
 * and since ADR-016 it can turn matched contours instead of sliding them. The
 * mode select next to Play has three states:
 *
 * - `auto` — automatic matching, linear interpolation (pre-ADR-015 behaviour);
 * - `table` — the manifest's declared table, linear interpolation;
 * - `table + rotation` — the declared table and `rotation: "auto"` (what ships
 *   for the three rotation probes; a no-op for pairs below the 20° threshold).
 */

import type { MotionDriver } from "@fluxionkine/core";
import { bind, getDefaultScheduler, motionValue, spring } from "@fluxionkine/core";
import { bindAttribute } from "@fluxionkine/dom";
import type { Finding, IconDefinition, MorphPair } from "@fluxionkine/icons";
import { MORPH_PAIRS, iconById, pathDataOf, validateMorphPair } from "@fluxionkine/icons";
import type { MorphOptions, MorphOutput, MorphPlan, MorphSampling } from "@fluxionkine/morph";
import { createMorphPlan } from "@fluxionkine/morph";

import { createReadout, prefersReducedMotion, query } from "../shared/demo";
import { attrs, el, svgEl } from "./dom";
import { countFindings, countsText, renderFindings } from "./validation";

type BenchMode = "auto" | "table" | "table+rotation";

const SPRING = { stiffness: 170, damping: 26, mass: 1 };
const SAMPLES = 64;
const THUMB_STOPS = [0.25, 0.5, 0.75] as const;

interface Thumb {
  readonly stop: number;
  readonly path: SVGPathElement;
}

function pairFindings(pair: MorphPair, from: IconDefinition, to: IconDefinition): Finding[] {
  try {
    return [...validateMorphPair(pair, from, to)];
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return [{ rule: "morph.validator", severity: "error", message }];
  }
}

export function mountBench(): void {
  const select = query<HTMLSelectElement>("#pair-select");
  const slider = query<HTMLInputElement>("#t-slider");
  const tOut = query<HTMLOutputElement>("#t-out");
  const play = query<HTMLButtonElement>("#bench-play");
  const rewind = query<HTMLButtonElement>("#bench-rewind");
  const modeSelect = query<HTMLSelectElement>("#bench-mode");
  const pathElement = query<SVGPathElement>("#bench-path");
  const pairLabel = query<HTMLElement>("#bench-pair-label");
  const thumbs = query<HTMLElement>("#bench-thumbs");
  const tValue = query<HTMLElement>("#bench-t");
  const driverValue = query<HTMLElement>("#bench-driver");
  const contoursValue = query<HTMLElement>("#bench-contours");
  const pairList = query<HTMLElement>("#pair-findings");
  const pairCounts = query<HTMLElement>("#pair-counts");
  const status = query<HTMLElement>("#bench-status");

  const samplingButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-sampling]"),
  );
  const outputButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-output]"),
  );

  let sampling: MorphSampling = "fixed";
  let output: MorphOutput = "polyline";
  /** Which of the three planning modes the bench is in (ADR-015 / ADR-016). */
  let mode: BenchMode = "table";
  let currentPair: MorphPair | null = null;
  let transportEnabled: boolean = true;
  let fromIcon: IconDefinition | null = null;
  let toIcon: IconDefinition | null = null;
  let plan: MorphPlan | null = null;
  let unbind: (() => void) | null = null;
  let driver: MotionDriver | null = null;
  let validation: readonly Finding[] = [];

  const scheduler = getDefaultScheduler();
  const progress = motionValue(0);
  const data = motionValue("");
  const sink = (next: string): void => data.set(next);

  bindAttribute(pathElement, "d", data);

  function announce(message: string): void {
    status.textContent = message;
  }

  const requestReadout = createReadout(scheduler, (): void => {
    const value = progress.get();
    const text = value.toFixed(3);
    tOut.textContent = text;
    tValue.textContent = text;
    slider.value = String(value);
    const running = driver !== null && driver.isRunning();
    driverValue.textContent = running ? "SPRING" : "IDLE";
    driverValue.classList.toggle("is-idle", !running);
    driverValue.classList.toggle("is-running", running);
  });

  progress.subscribe(requestReadout);

  const thumbRefs: Thumb[] = [];
  for (const stop of THUMB_STOPS) {
    const figure = el("figure", "thumb");
    const svg = svgEl("svg", "thumb-glyph");
    attrs(svg, { viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" });
    const thumbPath = svgEl("path");
    attrs(thumbPath, { d: "", fill: "currentColor" });
    svg.append(thumbPath);
    figure.append(svg, el("figcaption", "thumb-caption", `t ${stop.toFixed(2)}`));
    thumbs.append(figure);
    thumbRefs.push({ stop, path: thumbPath });
  }

  function setTransportDisabled(disabled: boolean): void {
    transportEnabled = !disabled;
    play.disabled = disabled;
    rewind.disabled = disabled;
    slider.disabled = disabled;
    modeSelect.disabled = disabled;
    for (const button of samplingButtons) {
      button.disabled = disabled;
    }
    for (const button of outputButtons) {
      button.disabled = disabled;
    }
    syncModeButtons();
  }

  function syncModeButtons(): void {
    for (const button of samplingButtons) {
      button.setAttribute("aria-pressed", String(button.dataset["sampling"] === sampling));
    }
    for (const button of outputButtons) {
      button.setAttribute("aria-pressed", String(button.dataset["output"] === output));
    }
    const hasTable = currentPair !== null && transportEnabled;
    modeSelect.disabled = !hasTable;
    modeSelect.value = mode;
    modeSelect.title = hasTable
      ? "auto: automatic matching, linear; table: declared correspondence, linear; table + rotation: declared correspondence and ADR-016 rotation (what ships for the three probes)."
      : "No morph pair is registered.";
  }

  function renderPairFindings(extra?: Finding): void {
    const findings = extra === undefined ? validation : [...validation, extra];
    renderFindings(
      pairList,
      findings,
      "No findings — the table is complete on both sides and agrees with the matcher.",
    );
    pairCounts.textContent = countsText(countFindings(findings));
  }

  /** Plan options for the current mode: the table and rotation as selected. */
  function planOptions(): MorphOptions {
    const base: MorphOptions = { samples: SAMPLES, sampling, output };
    if (mode === "auto" || currentPair === null) {
      return base;
    }
    if (mode === "table") {
      return { ...base, correspondence: currentPair.contourMap };
    }
    return { ...base, correspondence: currentPair.contourMap, rotation: "auto" };
  }

  function buildPlan(): void {
    if (fromIcon === null || toIcon === null) {
      return;
    }
    let next: MorphPlan;
    try {
      next = createMorphPlan(pathDataOf(fromIcon), pathDataOf(toIcon), planOptions());
    } catch (error: unknown) {
      plan = null;
      const message = error instanceof Error ? error.message : String(error);
      renderPairFindings({ rule: "morph.plan", severity: "error", message });
      setTransportDisabled(true);
      announce("The morph plan could not be built for this pair.");
      return;
    }

    plan = next;
    unbind?.();
    unbind = bind(progress, next, sink);
    for (const thumb of thumbRefs) {
      thumb.path.setAttribute("d", next.sample(thumb.stop));
    }
    syncModeButtons();
    requestReadout();
  }

  function applyPair(index: number): void {
    const candidate = MORPH_PAIRS[index] ?? null;
    unbind?.();
    unbind = null;
    plan = null;
    driver?.stop();
    driver = null;
    fromIcon = null;
    toIcon = null;
    currentPair = null;
    validation = [];

    if (candidate === null) {
      select.value = "";
      pairLabel.textContent = "no pair";
      contoursValue.textContent = "—";
      pairCounts.textContent = "—";
      renderFindings(pairList, [], "No morph pair is registered.");
      setTransportDisabled(true);
      return;
    }

    select.value = String(index);
    pairLabel.textContent = `${candidate.from} → ${candidate.to}`;
    const from = iconById(candidate.from);
    const to = iconById(candidate.to);
    if (from === undefined || to === undefined) {
      contoursValue.textContent = "—";
      renderPairFindings({
        rule: "morph.contour-map",
        severity: "error",
        message: `Unknown icon id: expected "${candidate.from}" and "${candidate.to}" in the registry.`,
      });
      setTransportDisabled(true);
      announce("Pair cannot be planned: an icon id is missing from the registry.");
      return;
    }

    fromIcon = from;
    toIcon = to;
    currentPair = candidate;
    mode = candidate.rotation === "auto" ? "table+rotation" : "table";
    validation = pairFindings(candidate, from, to);
    contoursValue.textContent = `${from.contours.length} → ${to.contours.length}`;
    renderPairFindings();
    setTransportDisabled(false);
    buildPlan();
    requestReadout();
    announce(`Pair ${candidate.from} to ${candidate.to}.`);
  }

  function stopDriver(): void {
    driver?.stop();
    driver = null;
  }

  select.addEventListener("change", (): void => {
    const index = Number.parseInt(select.value, 10);
    if (Number.isInteger(index)) {
      applyPair(index);
    }
  });

  slider.addEventListener("input", (): void => {
    stopDriver();
    const value = Number.parseFloat(slider.value);
    if (!Number.isFinite(value)) {
      return;
    }
    progress.set(value);
    requestReadout();
  });

  for (const button of samplingButtons) {
    button.addEventListener("click", (): void => {
      const next = button.dataset["sampling"];
      if (next !== "fixed" && next !== "adaptive") {
        return;
      }
      if (next === sampling) {
        return;
      }
      sampling = next;
      buildPlan();
      announce(`Sampling ${next}.`);
    });
  }

  for (const button of outputButtons) {
    button.addEventListener("click", (): void => {
      const next = button.dataset["output"];
      if (next !== "polyline" && next !== "bezier") {
        return;
      }
      if (next === output) {
        return;
      }
      output = next;
      buildPlan();
      announce(`Output ${next}.`);
    });
  }

  modeSelect.addEventListener("change", (): void => {
    if (currentPair === null) {
      return;
    }
    const next = modeSelect.value;
    if (next !== "auto" && next !== "table" && next !== "table+rotation") {
      return;
    }
    mode = next;
    buildPlan();
    announce(
      next === "auto"
        ? "Planning with automatic matching."
        : next === "table"
          ? "Planning with the declared correspondence table (ADR-015)."
          : "Planning with the declared table and rotation auto (ADR-016).",
    );
  });

  play.addEventListener("click", (): void => {
    if (plan === null) {
      return;
    }
    if (prefersReducedMotion()) {
      stopDriver();
      progress.set(1);
      announce("Reduced motion is on: jumped to t = 1.000.");
      requestReadout();
      return;
    }
    driver = spring(progress, 1, {
      ...SPRING,
      onComplete: (): void => {
        driver = null;
        announce("Spring settled at t = 1.000.");
        requestReadout();
      },
    });
    announce("Spring started toward t = 1.000.");
    requestReadout();
  });

  rewind.addEventListener("click", (): void => {
    stopDriver();
    progress.set(0);
    announce("Progress reset to t = 0.000.");
    requestReadout();
  });

  select.replaceChildren();
  MORPH_PAIRS.forEach((candidate, index) => {
    const option = el("option");
    option.value = String(index);
    option.textContent = `${candidate.from} → ${candidate.to}`;
    select.append(option);
  });
  select.disabled = MORPH_PAIRS.length === 0;

  syncModeButtons();
  applyPair(0);
  requestReadout();
}
