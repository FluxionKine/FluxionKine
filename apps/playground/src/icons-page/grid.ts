/**
 * Specimen grid: one card per registered icon.
 *
 * Every card is built from the registry at runtime — no id, count or family is
 * hardcoded — so the page grows with `ICONS`. Construction is a per-card pane
 * inside a fixed-size specimen, which is why toggling it cannot shift layout.
 */

import type { IconReport } from "@fluxionkine/icons";
import type { IconDefinition } from "@fluxionkine/icons";

import { query } from "../shared/demo";
import { el } from "./dom";
import {
  GROUNDS,
  ICON_SIZES,
  constructionSvg,
  glyphSvg,
  roleCounts,
} from "./specimen";
import { renderFindings } from "./validation";

interface CardPanes {
  readonly normal: HTMLElement;
  readonly construction: HTMLElement;
  readonly summary: HTMLElement;
  readonly chips: HTMLElement;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function specimenLabel(): HTMLSpanElement {
  const label = el("span", "specimen-label", "24 u");
  label.setAttribute("aria-hidden", "true");
  return label;
}

function glyphPane(icon: IconDefinition): HTMLDivElement {
  const pane = el("div", "specimen-pane specimen-pane--normal");
  pane.append(glyphSvg(icon, 72));
  return pane;
}

function constructionPane(icon: IconDefinition): HTMLDivElement {
  const pane = el("div", "specimen-pane specimen-pane--construction");
  pane.hidden = true;
  try {
    pane.append(constructionSvg(icon));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    pane.append(el("p", "specimen-fallback", `Overlay unavailable: ${message}`));
  }
  return pane;
}

function contourStrip(icon: IconDefinition): {
  strip: HTMLElement;
  summary: HTMLElement;
  chips: HTMLElement;
} {
  const { outer, holes } = roleCounts(icon);
  const strip = el("div", "contour-strip");

  const summary = el(
    "p",
    "contour-summary",
    `${plural(icon.contours.length, "contour", "contours")} · ${outer} outer · ${plural(
      holes,
      "hole",
      "holes",
    )}`,
  );

  const chips = el("ul", "contour-chips");
  chips.hidden = true;
  for (const spec of icon.contours) {
    const chip = el("li", `contour-chip contour-chip--${spec.role}`);
    chip.title = `${spec.role} · ${spec.name}`;
    const dot = el("span", "contour-dot");
    dot.setAttribute("aria-hidden", "true");
    chip.append(dot, el("span", "sr-only", `${spec.role} `), el("span", "contour-name", spec.name));
    chips.append(chip);
  }

  strip.append(summary, chips);
  return { strip, summary, chips };
}

function groundTile(
  icon: IconDefinition,
  size: number,
  ground: (typeof GROUNDS)[number],
): HTMLElement {
  const tile = el("div", `tile tile--${ground}`);
  tile.title = `${icon.id} at ${size} px on the ${ground} ground`;
  tile.append(glyphSvg(icon, size));
  return tile;
}

function sizeMatrix(icon: IconDefinition): HTMLElement {
  const matrix = el("div", "sizes");
  matrix.setAttribute("role", "group");
  matrix.setAttribute(
    "aria-label",
    `True-size renderings of ${icon.id} at 16, 20, 24 and 32 pixels on light and dark grounds`,
  );

  const head = el("div", "sizes-head");
  const corner = el("span", "sizes-corner");
  corner.setAttribute("aria-hidden", "true");
  head.append(corner, el("span", "sizes-ground", "Light"), el("span", "sizes-ground", "Dark"));
  matrix.append(head);

  for (const size of ICON_SIZES) {
    const row = el("div", "size-row");
    const label = el("span", "size-label");
    label.append(String(size), el("span", "unit", "px"));
    row.append(label, groundTile(icon, size, "light"), groundTile(icon, size, "dark"));
    matrix.append(row);
  }
  return matrix;
}

function findingsSection(
  report: IconReport,
  index: number,
): { button: HTMLButtonElement; panel: HTMLElement } {
  const button = el("button", "findings-toggle");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  const panelId = `icon-findings-${index}`;
  button.setAttribute("aria-controls", panelId);

  const counts = el("span", "finding-counts");
  const badge = (
    className: string,
    count: number,
    label: string,
  ): HTMLSpanElement => {
    const node = el("span", `finding-count ${className}${count === 0 ? " is-zero" : ""}`);
    node.textContent = `${count} ${label}`;
    return node;
  };
  counts.append(
    badge("finding-count--error", report.errors, "err"),
    badge("finding-count--warning", report.warnings, "warn"),
    badge("finding-count--info", report.infos, "info"),
  );

  const chevron = el("span", "chev", "+");
  chevron.setAttribute("aria-hidden", "true");

  button.append(el("span", "findings-label", "Validation"), counts, chevron);

  const panel = el("div", "findings");
  panel.id = panelId;
  panel.hidden = true;
  const list = el("ul", "findings-list");
  renderFindings(
    list,
    report.findings,
    "No findings — this icon passes every rule the validator runs.",
  );
  panel.append(list);

  button.addEventListener("click", (): void => {
    const expanded = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", String(!expanded));
    panel.hidden = expanded;
    chevron.textContent = expanded ? "+" : "−";
  });

  return { button, panel };
}

function iconCard(
  icon: IconDefinition,
  report: IconReport,
  index: number,
  panes: CardPanes[],
): HTMLElement {
  const card = el("article", "icon-card");
  card.dataset["iconId"] = icon.id;

  const head = el("header", "icon-head");
  const specimen = el("div", "specimen");
  const normal = glyphPane(icon);
  const construction = constructionPane(icon);
  specimen.append(normal, construction, specimenLabel());

  const ident = el("div", "icon-ident");
  const title = el("h3", "icon-id", icon.id);
  title.id = `icon-title-${index}`;
  card.setAttribute("aria-labelledby", title.id);
  const concept = el("p", "icon-concept", icon.concept);
  concept.title = icon.concept;
  const variant = icon.variant ?? "outline";
  ident.append(title, el("p", "icon-family", `${icon.family} · ${variant}`), concept);
  head.append(specimen, ident);

  const { strip, summary, chips } = contourStrip(icon);
  const { button, panel } = findingsSection(report, index);

  panes.push({ normal, construction, summary, chips });
  card.append(head, strip, sizeMatrix(icon), button, panel);
  return card;
}

/** Builds the grid, wires the construction toggle and returns nothing. */
export function mountGrid(
  icons: readonly IconDefinition[],
  reports: readonly IconReport[],
): void {
  const grid = query<HTMLElement>("#icon-grid");
  const toggle = query<HTMLButtonElement>("#construction-toggle");
  const stateLabel = query<HTMLElement>("[data-construction-state]");
  const status = query<HTMLElement>("#grid-status");
  const meta = query<HTMLElement>("#grid-meta");

  const contourTotal = icons.reduce((sum, icon) => sum + icon.contours.length, 0);
  meta.textContent = `${plural(icons.length, "icon", "icons")} · ${plural(
    contourTotal,
    "contour",
    "contours",
  )} · ${GROUNDS.length * ICON_SIZES.length} renderings each`;

  const panes: CardPanes[] = [];
  if (icons.length === 0) {
    grid.append(
      el(
        "p",
        "wb-empty",
        "The registry is empty. Add a definition under packages/icons/src/icons/ and reload.",
      ),
    );
    toggle.disabled = true;
  } else {
    icons.forEach((icon, index) => {
      const report = reports[index];
      if (report === undefined) {
        return;
      }
      grid.append(iconCard(icon, report, index, panes));
    });
  }

  const apply = (on: boolean): void => {
    toggle.setAttribute("aria-pressed", String(on));
    stateLabel.textContent = on ? "on" : "off";
    for (const pane of panes) {
      pane.normal.hidden = on;
      pane.construction.hidden = !on;
      pane.summary.hidden = on;
      pane.chips.hidden = !on;
    }
    status.textContent = on
      ? `Construction overlay on for ${plural(icons.length, "icon", "icons")}. The 24-unit grid, the 2 to 22 safe area, anchors, start points and direction are shown.`
      : "Construction overlay off.";
  };

  toggle.addEventListener("click", (): void => {
    apply(toggle.getAttribute("aria-pressed") !== "true");
  });

  apply(false);
}
