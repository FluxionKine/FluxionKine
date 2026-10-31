/**
 * Validation helpers shared by the specimen grid and the morph bench.
 *
 * `validateIcon` is defined to throw only when the geometry is unparsable. A
 * review sheet must survive one bad definition, so `safeReport` turns the throw
 * into an error finding instead of letting it blank the page.
 */

import type { Finding, IconDefinition, IconReport } from "@fluxionkine/icons";
import { validateIcon } from "@fluxionkine/icons";

import { el } from "./dom";

export interface SeverityTotals {
  readonly errors: number;
  readonly warnings: number;
  readonly infos: number;
}

export function countFindings(findings: readonly Finding[]): SeverityTotals {
  let errors = 0;
  let warnings = 0;
  let infos = 0;
  for (const finding of findings) {
    if (finding.severity === "error") {
      errors += 1;
    } else if (finding.severity === "warning") {
      warnings += 1;
    } else {
      infos += 1;
    }
  }
  return { errors, warnings, infos };
}

export function summarize(reports: readonly IconReport[]): SeverityTotals {
  let errors = 0;
  let warnings = 0;
  let infos = 0;
  for (const report of reports) {
    errors += report.errors;
    warnings += report.warnings;
    infos += report.infos;
  }
  return { errors, warnings, infos };
}

/** Never throws: an unparsable definition becomes a single error finding. */
export function safeReport(icon: IconDefinition): IconReport {
  try {
    return validateIcon(icon);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id: icon.id,
      findings: [{ rule: "validator.crash", severity: "error", message }],
      errors: 1,
      warnings: 0,
      infos: 0,
      ok: false,
      waived: 0,
    };
  }
}

/** Render findings into a list element, replacing whatever was there. */
export function renderFindings(
  list: HTMLElement,
  findings: readonly Finding[],
  emptyText: string,
): void {
  list.replaceChildren();
  if (findings.length === 0) {
    const empty = el("li", "finding finding--empty", emptyText);
    list.append(empty);
    return;
  }

  for (const finding of findings) {
    const item = el("li", `finding finding--${finding.severity}`);
    const severity = el("span", "finding-sev", finding.severity);
    severity.setAttribute("aria-hidden", "true");
    const body = el("div", "finding-body");
    body.append(
      el("code", "finding-rule", finding.rule),
      el("span", "finding-msg", finding.message),
    );
    item.append(severity, body);
    list.append(item);
  }
}

/** The visible one-line counts used in a card footer and in the morph bench. */
export function countsText(totals: SeverityTotals): string {
  return `${totals.errors} err · ${totals.warnings} warn · ${totals.infos} info`;
}
