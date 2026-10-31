/**
 * The generated catalog: every SVG plus `manifest.json`, as strings.
 *
 * `catalog()` is a pure function so the drift test can compare it with what is
 * committed and the preview page can render the same bytes without a bundler
 * plugin. Disk I/O lives in `test/generate.test.ts` only — `src/` must stay
 * runnable in a browser (ADR-014 §6).
 *
 * The manifest is hand-serialized rather than `JSON.stringify`-ed so the
 * `contourMap` entries stay on one line each. That is how the file read before
 * the migration, and keeping it makes the diff readable.
 */

import type { IconDefinition } from "./construct/types";
import { ICONS, MORPH_PAIRS } from "./icons/index";
import type { MorphPair } from "./validate";
import { svgOf } from "./write";

export interface CatalogFile {
  /** Path relative to `packages/icons`. */
  readonly path: string;
  readonly content: string;
}

/** Manifest `author` for every icon; the geometry is generated, not drawn. */
export const ICON_AUTHOR: string = "FluxionKine icon tooling (packages/icons)";

/** Manifest `date`. Fixed on purpose: the output must not depend on the clock. */
export const ICON_DATE: string = "2026-10-31";

/** Manifest `status` for the pilot set (ADR-014: complete set waits for review). */
export const ICON_STATUS: string = "draft";

function quote(value: string): string {
  return JSON.stringify(value);
}

/** A contour index or `null`: the three-state links of ADR-015 §1. */
function indexOrNull(value: number | null): string {
  return value === null ? "null" : String(value);
}

/** Serializes `manifest.json` from the registry. */
export function manifestJson(
  icons: readonly IconDefinition[] = ICONS,
  pairs: readonly MorphPair[] = MORPH_PAIRS,
): string {
  const lines: string[] = ["{"];
  if (icons.length === 0) {
    lines.push('  "icons": [],');
  } else {
    lines.push('  "icons": [');
    icons.forEach((icon, index) => {
      const comma = index === icons.length - 1 ? "" : ",";
      lines.push("    {");
      lines.push(`      "id": ${quote(icon.id)},`);
      if ((icon.variant ?? "outline") === "solid") {
        lines.push(`      "baseId": ${quote(icon.baseId ?? icon.id.replace(/-solid$/, ""))},`);
      }
      lines.push(`      "variant": ${quote(icon.variant ?? "outline")},`);
      lines.push(`      "family": ${quote(icon.family)},`);
      lines.push(`      "concept": ${quote(icon.concept)},`);
      if ((icon.variant ?? "outline") === "outline" && icon.solidSameAsOutline === true) {
        lines.push('      "solidSameAsOutline": true,');
      }
      lines.push(`      "author": ${quote(ICON_AUTHOR)},`);
      lines.push(`      "date": ${quote(ICON_DATE)},`);
      lines.push(`      "status": ${quote(ICON_STATUS)},`);
      lines.push(`      "contours": ${icon.contours.length}`);
      lines.push(`    }${comma}`);
    });
    lines.push("  ],");
  }

  if (pairs.length === 0) {
    lines.push('  "morphPairs": []');
  } else {
    lines.push('  "morphPairs": [');
    pairs.forEach((pair, index) => {
      const comma = index === pairs.length - 1 ? "" : ",";
      lines.push("    {");
      lines.push(`      "from": ${quote(pair.from)},`);
      lines.push(`      "to": ${quote(pair.to)},`);
      lines.push('      "contourMap": [');
      pair.contourMap.forEach((link, linkIndex) => {
        const linkComma = linkIndex === pair.contourMap.length - 1 ? "" : ",";
        lines.push(
          `        { "from": ${indexOrNull(link.from)}, "to": ${indexOrNull(link.to)} }${linkComma}`,
        );
      });
      lines.push(pair.rotation === undefined ? "      ]" : "      ],");
      if (pair.rotation !== undefined) {
        lines.push(`      "rotation": ${quote(pair.rotation)}`);
      }
      lines.push(`    }${comma}`);
    });
    lines.push("  ]");
  }
  lines.push("}");
  return `${lines.join("\n")}\n`;
}

/** Every generated file, in a stable order: SVGs by id, then the manifest. */
export function catalog(): readonly CatalogFile[] {
  const files: CatalogFile[] = ICONS.map((icon) => ({
    path: `svg/${icon.id}.svg`,
    content: svgOf(icon),
  }));
  files.push({ path: "manifest.json", content: manifestJson() });
  return files;
}

/** The SVG for one icon id, or `undefined`. */
export function svgById(id: string): string | undefined {
  const icon = ICONS.find((candidate) => candidate.id === id);
  return icon === undefined ? undefined : svgOf(icon);
}

/** The definition for one icon id, or `undefined`. */
export function iconById(id: string): IconDefinition | undefined {
  return ICONS.find((candidate) => candidate.id === id);
}

/**
 * The declared morph pair between two icon ids, in that direction, or `undefined`.
 *
 * The table it carries is what the engine renders (ADR-015), so a caller that
 * already knows the two ids — Demo D, the bench — should look the pair up here
 * rather than restate the correspondence.
 */
export function morphPairBetween(from: string, to: string): MorphPair | undefined {
  return MORPH_PAIRS.find((pair) => pair.from === from && pair.to === to);
}

/** The registry, re-exported for callers that iterate icons. */
export { ICONS, MORPH_PAIRS };
