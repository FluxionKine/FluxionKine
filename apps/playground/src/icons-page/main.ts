import "../style.css";
import "./icons.css";

import { ICONS, MORPH_PAIRS, validateSet } from "@fluxionkine/icons";

import { query } from "../shared/demo";
import { mountBench } from "./bench";
import { el } from "./dom";
import { mountGrid } from "./grid";
import { GROUNDS, ICON_SIZES } from "./specimen";
import { safeReport, summarize } from "./validation";

/**
 * Icon review workbench.
 *
 * Everything is derived from the registry at load time: the card count, the
 * morph-pair options, the family labels and the finding totals. Nothing here
 * names an icon, so adding definitions needs no page change.
 *
 * Reports come from `validateSet` rather than per-icon `validateIcon`, because
 * `ink.outlier` is the one rule that needs the whole variant group's median;
 * if a definition is unparsable the set call throws, so the per-icon safe path
 * is kept as the fallback that still renders the page.
 */

const reports = ((): ReturnType<typeof safeReport>[] => {
  try {
    return [...validateSet(ICONS, MORPH_PAIRS).reports];
  } catch {
    return ICONS.map((icon) => safeReport(icon));
  }
})();
const totals = summarize(reports);

mountGrid(ICONS, reports);
mountBench();

query<HTMLElement>("#stat-icons").textContent = String(ICONS.length);
query<HTMLElement>("#stat-renderings").textContent = String(
  ICONS.length * ICON_SIZES.length * GROUNDS.length,
);
query<HTMLElement>("#stat-pairs").textContent = String(MORPH_PAIRS.length);

const findingsOut = query<HTMLElement>("#stat-findings");
const part = (
  severity: "error" | "warning" | "info",
  count: number,
  suffix: string,
  title: string,
): HTMLElement => {
  const node = el(
    "span",
    `stat-sev stat-sev--${severity}${count === 0 ? " is-zero" : ""}`,
  );
  if (title !== "") {
    node.title = title;
  }
  node.append(el("span", "stat-count", String(count)), el("span", "stat-label", suffix));
  return node;
};
findingsOut.replaceChildren(
  part("error", totals.errors, "E", "errors"),
  el("span", "stat-sep", "·"),
  part("warning", totals.warnings, "W", "warnings"),
  el("span", "stat-sep", "·"),
  part("info", totals.infos, "I", "infos"),
);
findingsOut.setAttribute(
  "aria-label",
  `${String(totals.errors)} errors, ${String(totals.warnings)} warnings, ${String(
    totals.infos,
  )} infos`,
);
