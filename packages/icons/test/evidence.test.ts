/// <reference types="node" />
/**
 * Review-packet generator (the STOP deliverable of ADR-014 §6, extended for the
 * ADR-015 stop).
 *
 * Writes one HTML sheet per morph pair into `docs/evidence/icons/`, five frames
 * wide at t = 0 / 0.25 / 0.5 / 0.75 / 1, rendered by the real planner in two
 * rows: **automatic matching** (what the engine did before ADR-015) and the
 * **declared correspondence table** (what the manifest says and what the engine
 * now renders). The two strips in one file are the before/after the owner is
 * asked to compare.
 *
 * The sheet is static: open it, or screenshot it, with no build step — the point
 * is that the frames in the packet are the engine's output, not a redrawing.
 *
 * Opt-in on purpose (`npm run evidence -w @fluxionkine/icons`): `npm test` must
 * never write outside the package.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { createMorphPlan } from "@fluxionkine/morph";

import { ICONS, MORPH_PAIRS, iconById, svgById } from "../src/catalog";
import { pathDataOf } from "../src/write";

const packageRoot: string = join(dirname(fileURLToPath(import.meta.url)), "..");
const evidenceDirectory: string = join(packageRoot, "..", "..", "docs", "evidence", "icons");
const writeMode: boolean = process.env["FLUXIONKINE_WRITE_EVIDENCE"] === "1";

const FRAME_T: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
const FRAME_SIZE = 96;

interface Strip {
  readonly label: string;
  readonly frames: readonly string[];
}

function frameSvg(d: string): string {
  return `<svg viewBox="0 0 24 24" width="${FRAME_SIZE}" height="${FRAME_SIZE}" role="img" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

/** One icon at a true CSS pixel size, for the overview sheet. */
function specimenSvg(d: string, size: number): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" role="img" aria-label="icon"><path d="${d}" fill="currentColor"/></svg>`;
}

function iconCell(d: string, id: string, size: number): string {
  return `<figure class="icon"><div class="glyph" style="height:${String(Math.max(size, 24))}px">${specimenSvg(d, size)}</div><figcaption>${id}</figcaption></figure>`;
}

/** The settings SVG as committed at de7a3d6, before the A1 stroke rework. */
const SETTINGS_BEFORE_D =
  "M11.68 2.78 C11.86 2.62 12.14 2.62 12.32 2.78 L14.91 4.98 L18.29 5.25 C18.54 5.27 18.73 5.46 18.75 5.71 L19.02 9.09 L21.22 11.68 C21.38 11.86 21.38 12.14 21.22 12.32 L19.02 14.91 L18.75 18.29 C18.73 18.54 18.54 18.73 18.29 18.75 L14.91 19.02 L12.32 21.22 C12.14 21.38 11.86 21.38 11.68 21.22 L9.09 19.02 L5.71 18.75 C5.46 18.73 5.27 18.54 5.25 18.29 L4.98 14.91 L2.78 12.32 C2.62 12.14 2.62 11.86 2.78 11.68 L4.98 9.09 L5.25 5.71 C5.27 5.46 5.46 5.27 5.71 5.25 L9.09 4.98 Z M12 9 C10.34 9 9 10.34 9 12 C9 13.66 10.34 15 12 15 C13.66 15 15 13.66 15 12 C15 10.34 13.66 9 12 9 Z";

/** link as committed at de7a3d6: one closed stadium, 80.94 u² of ink. */
const LINK_BEFORE_D =
  "M6 8 L18 8 C19.66 8 21 9.34 21 11 L21 13 C21 14.66 19.66 16 18 16 L6 16 C4.34 16 3 14.66 3 13 L3 11 C3 9.34 4.34 8 6 8 Z M6 10 C5.45 10 5 10.45 5 11 L5 13 C5 13.55 5.45 14 6 14 L18 14 C18.55 14 19 13.55 19 13 L19 11 C19 10.45 18.55 10 18 10 Z";

/** alert-triangle as committed at de7a3d6: stem only, 120.09 u² of ink. */
const ALERT_BEFORE_D =
  "M3 20 L21 20 C21.55 20 22 20.45 22 21 C22 21.55 21.55 22 21 22 L3 22 C2.45 22 2 21.55 2 21 C2 20.45 2.45 20 3 20 Z M2.12 20.53 L11.12 3.53 C11.37 3.04 11.98 2.86 12.47 3.12 C12.96 3.37 13.14 3.98 12.88 4.47 L3.88 21.47 C3.63 21.96 3.02 22.14 2.53 21.88 C2.04 21.63 1.86 21.02 2.12 20.53 Z M20.12 21.47 L11.12 4.47 C10.86 3.98 11.04 3.37 11.53 3.12 C12.02 2.86 12.63 3.04 12.88 3.53 L21.88 20.53 C22.14 21.02 21.96 21.63 21.47 21.88 C20.98 22.14 20.37 21.96 20.12 21.47 Z M13 14 L13 17 C13 17.55 12.55 18 12 18 C11.45 18 11 17.55 11 17 L11 14 C11 13.45 11.45 13 12 13 C12.55 13 13 13.45 13 14 Z";

function compareSection(
  id: string,
  title: string,
  before: string,
  after: string,
  beforeNote: string,
  afterNote: string,
): string {
  const cell = (d: string, note: string): string =>
    `<figure class="compare-cell"><div class="row"><div class="glyph">${specimenSvg(d, 16)}</div><div class="glyph">${specimenSvg(d, 64)}</div></div><figcaption>${note}</figcaption></figure>`;
  return `<section class="light" id="${id}">
      <h1>${title}</h1>
      <h2>16 px (1x) and 64 px (4x)</h2>
      <div class="compare">
        ${cell(before, beforeNote)}
        ${cell(after, afterNote)}
      </div>
    </section>`;
}

/**
 * The Wave 1 overview: outline and solid variants in separate grids, at 24 and
 * 16 px, on both grounds. Each group has an id so the review packet can
 * screenshot one grid at a time.
 */
function overview(icons: readonly { id: string; d: string; variant: "outline" | "solid" }[]): string {
  const outlines = icons.filter((icon) => icon.variant === "outline");
  const solids = icons.filter((icon) => icon.variant === "solid");

  const grid = (group: readonly { id: string; d: string }[], size: number): string =>
    group.map((icon) => iconCell(icon.d, icon.id, size)).join("\n");

  const block = (group: readonly { id: string; d: string }[], id: string, title: string, size: number): string =>
    `      <h2>${title}</h2>\n      <div class="grid" id="${id}">\n${grid(group, size)}\n      </div>`;

  const dOf = (id: string): string => svgById(id)?.match(/d="([^"]+)"/)?.[1] ?? "";

  const settings = `<section class="light" id="settings-compare">
      <h1>settings — before (solid gear) and after (stroke gear)</h1>
      <h2>16 px (1x) and 64 px (4x)</h2>
      <div class="compare">
        <figure class="compare-cell"><div class="row"><div class="glyph">${specimenSvg(SETTINGS_BEFORE_D, 16)}</div><div class="glyph">${specimenSvg(SETTINGS_BEFORE_D, 64)}</div></div><figcaption>before · solid gear · 192.50 u²</figcaption></figure>
        <figure class="compare-cell"><div class="row"><div class="glyph">${specimenSvg(dOf("settings"), 16)}</div><div class="glyph">${specimenSvg(dOf("settings"), 64)}</div></div><figcaption>after · stroke gear · 105.44 u²</figcaption></figure>
      </div>
    </section>`;

  const linkCompare = compareSection(
    "link-compare",
    "link — before (one closed link) and after (two open links)",
    LINK_BEFORE_D,
    dOf("link"),
    "before · closed stadium · 80.94 u² · 16 px reads as an empty capsule",
    "after · two 3/4 arc bands · 100.53 u² · reads as two links at 16 px",
  );

  const alertCompare = compareSection(
    "alert-triangle-compare",
    "alert-triangle — before (stem only) and after (stem + dot)",
    ALERT_BEFORE_D,
    dOf("alert-triangle"),
    "before · stem only · 120.09 u² · 16 px reads as a vertical line",
    "after · stem + dot · 122.34 u² · the dot is visible at 16 px",
  );

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Icon set — overview</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 12px/1.4 ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace; }
  .sheet { display: flex; flex-direction: column; }
  section { padding: 20px 24px 24px; }
  section + section { border-top: 1px solid rgba(128,128,128,.35); }
  h1 { margin: 0 0 4px; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; font-weight: 500; opacity: .7; }
  h2 { margin: 0 0 14px; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; font-weight: 500; opacity: .55; }
  .grid { display: flex; flex-wrap: wrap; gap: 18px 22px; }
  .icon { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; width: 64px; }
  .glyph { display: flex; align-items: center; justify-content: center; }
  figcaption { font-size: 10px; letter-spacing: .02em; opacity: .62; white-space: nowrap; }
  .light { background: #ffffff; color: #111114; }
  .dark { background: #0b0b0c; color: #ececee; }
  .compare { display: flex; gap: 48px; }
  .compare-cell { margin: 0; display: flex; flex-direction: column; gap: 10px; }
  .compare-cell .row { display: flex; align-items: end; gap: 24px; }
</style>
</head>
<body>
  <div class="sheet">
    <section class="light">
      <h1>FluxionKine icon set — Wave 1 overview (${String(icons.length)} registered files)</h1>
      <h2>outline · 24 px · light</h2>
      <div class="grid" id="overview-outline-24-light">
${grid(outlines, 24)}
      </div>
      <h2 style="margin-top:22px">outline · 16 px · light</h2>
      <div class="grid" id="overview-outline-16-light">
${grid(outlines, 16)}
      </div>
      ${block(solids, "overview-solid-24-light", "solid · 24 px · light", 24)}
      ${block(solids, "overview-solid-16-light", "solid · 16 px · light", 16)}
    </section>
${settings}
${linkCompare}
${alertCompare}
    <section class="dark">
      <h1>Wave 1 overview — dark ground</h1>
      <h2>outline · 24 px · dark</h2>
      <div class="grid" id="overview-outline-24-dark">
${grid(outlines, 24)}
      </div>
      <h2 style="margin-top:22px">outline · 16 px · dark</h2>
      <div class="grid" id="overview-outline-16-dark">
${grid(outlines, 16)}
      </div>
      ${block(solids, "overview-solid-24-dark", "solid · 24 px · dark", 24)}
      ${block(solids, "overview-solid-16-dark", "solid · 16 px · dark", 16)}
    </section>
  </div>
</body>
</html>
`;
}

function sheet(pair: { from: string; to: string }, strips: readonly Strip[]): string {
  const rows = strips
    .map((strip) => {
      const cells = strip.frames
        .map(
          (d, index) =>
            `<figure class="frame"><div class="mark">${frameSvg(d)}</div><figcaption>t = ${FRAME_T[index]}</figcaption></figure>`,
        )
        .join("\n");
      return `    <section class="row">
      <h2>${strip.label}</h2>
      <div class="strip">
${cells}
      </div>
    </section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${pair.from} → ${pair.to} — frame strips</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b0b0c; color: #ececee;
         font: 13px/1.5 ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace; }
  .sheet { padding: 24px; display: flex; flex-direction: column; gap: 20px; }
  h1 { margin: 0; font-size: 12px; letter-spacing: .18em; text-transform: uppercase; color: #9a9aa2; font-weight: 500; }
  h1 b { color: #ececee; font-weight: 500; letter-spacing: .06em; text-transform: none; }
  h2 { margin: 0 0 8px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #9a9aa2; font-weight: 500; }
  .row { display: flex; flex-direction: column; }
  .row + .row { border-top: 1px solid rgba(255,255,255,.09); padding-top: 20px; }
  .strip { display: flex; gap: 12px; }
  .frame { margin: 0; background: #131316; border: 1px solid rgba(255,255,255,.09); border-radius: 2px;
           padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .mark { color: #e8b04b; line-height: 0; }
  figcaption { font-size: 11px; color: #83838b; letter-spacing: .08em; }
</style>
</head>
<body>
  <div class="sheet">
    <h1><b>${pair.from} → ${pair.to}</b> · ${String(strips.length)} strips × ${String(FRAME_T.length)} frames · fixed / polyline</h1>
${rows}
  </div>
</body>
</html>
`;
}

describe("evidence sheets", () => {
  it("writes one frame strip per morph pair", () => {
    const written: string[] = [];
    for (const pair of MORPH_PAIRS) {
      const from = iconById(pair.from);
      const to = iconById(pair.to);
      if (from === undefined || to === undefined) {
        continue;
      }
      const fromD = pathDataOf(from);
      const toD = pathDataOf(to);
      const automatic = createMorphPlan(fromD, toD, { samples: 64 });
      const declared = createMorphPlan(fromD, toD, { samples: 64, correspondence: pair.contourMap });
      const strips: Strip[] = [
        { label: "automatic matching (before ADR-015)", frames: FRAME_T.map((t) => automatic.sample(t)) },
        {
          label:
            pair.rotation === "auto"
              ? "declared correspondence, rotation none (pre-ADR-016)"
              : "declared correspondence (what ships)",
          frames: FRAME_T.map((t) => declared.sample(t)),
        },
      ];
      if (pair.rotation === "auto") {
        const rotated = createMorphPlan(fromD, toD, {
          samples: 64,
          correspondence: pair.contourMap,
          rotation: "auto",
        });
        strips.push({
          label: "declared correspondence + rotation auto (ADR-016, what ships)",
          frames: FRAME_T.map((t) => rotated.sample(t)),
        });
      }
      const html = sheet(pair, strips);
      const target = join(evidenceDirectory, `morph-${pair.from}-to-${pair.to}.html`);
      if (writeMode) {
        mkdirSync(evidenceDirectory, { recursive: true });
        writeFileSync(target, html, "utf8");
        written.push(target);
      }
      expect(html).toContain("<svg");
      expect(html).toContain("declared correspondence");
    }
    if (writeMode) {
      process.stdout.write(`wrote ${String(written.length)} sheets into ${evidenceDirectory}\n`);
    }
  });

  it("writes the 24 / 16 px overview sheet with both variants", () => {
    const strips = ICONS.map((icon) => ({
      id: icon.id,
      d: pathDataOf(icon),
      variant: icon.variant ?? "outline",
    }));
    const html = overview(strips);
    if (writeMode) {
      mkdirSync(evidenceDirectory, { recursive: true });
      const target = join(evidenceDirectory, "overview.html");
      writeFileSync(target, html, "utf8");
      process.stdout.write(`wrote ${target}\n`);
    }
    expect(html).toContain('width="24"');
    expect(html).toContain('width="16"');
    for (const icon of ICONS) {
      expect(html).toContain(`<figcaption>${icon.id}</figcaption>`);
    }
    for (const id of [
      "overview-outline-24-light",
      "overview-outline-16-light",
      "overview-solid-24-light",
      "overview-solid-16-light",
      "overview-outline-24-dark",
      "overview-outline-16-dark",
      "overview-solid-24-dark",
      "overview-solid-16-dark",
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("settings-compare");
    expect(html).toContain("link-compare");
    expect(html).toContain("alert-triangle-compare");
  });
});
