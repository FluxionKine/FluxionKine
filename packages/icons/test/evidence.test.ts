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

import { MORPH_PAIRS, iconById } from "../src/catalog";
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
      const html = sheet(pair, [
        { label: "automatic matching (before ADR-015)", frames: FRAME_T.map((t) => automatic.sample(t)) },
        { label: "declared correspondence (what ships)", frames: FRAME_T.map((t) => declared.sample(t)) },
      ]);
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
});
