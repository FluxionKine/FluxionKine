/// <reference types="node" />
/**
 * Review-packet generator (the STOP deliverable of ADR-014 §6).
 *
 * Writes one HTML sheet per morph pair into `docs/evidence/icons/`, five frames
 * wide at t = 0 / 0.25 / 0.5 / 0.75 / 1, rendered by the real planner at the
 * default mode. The sheet is static: open it, or screenshot it, with no build
 * step — the point is that the frames in the packet are the engine's output, not
 * a redrawing.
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

function frameSvg(d: string): string {
  return `<svg viewBox="0 0 24 24" width="${FRAME_SIZE}" height="${FRAME_SIZE}" role="img" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

function sheet(pair: { from: string; to: string }, frames: readonly string[]): string {
  const cells = frames
    .map(
      (d, index) =>
        `<figure class="frame"><div class="mark">${frameSvg(d)}</div><figcaption>t = ${FRAME_T[index]}</figcaption></figure>`,
    )
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${pair.from} → ${pair.to} — frame strip</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b0b0c; color: #ececee;
         font: 13px/1.5 ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace; }
  .sheet { padding: 24px; display: flex; flex-direction: column; gap: 16px; }
  h1 { margin: 0; font-size: 12px; letter-spacing: .18em; text-transform: uppercase; color: #9a9aa2; font-weight: 500; }
  h1 b { color: #ececee; font-weight: 500; letter-spacing: .06em; text-transform: none; }
  .strip { display: flex; gap: 12px; }
  .frame { margin: 0; background: #131316; border: 1px solid rgba(255,255,255,.09); border-radius: 2px;
           padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
  .mark { color: #e8b04b; line-height: 0; }
  figcaption { font-size: 11px; color: #83838b; letter-spacing: .08em; }
</style>
</head>
<body>
  <div class="sheet">
    <h1><b>${pair.from} → ${pair.to}</b> · ${frames.length} frames · fixed / polyline</h1>
    <div class="strip">
${cells}
    </div>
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
      const plan = createMorphPlan(pathDataOf(from), pathDataOf(to), { samples: 64 });
      const frames = FRAME_T.map((t) => plan.sample(t));
      const html = sheet(pair, frames);
      const target = join(evidenceDirectory, `morph-${pair.from}-to-${pair.to}.html`);
      if (writeMode) {
        mkdirSync(evidenceDirectory, { recursive: true });
        writeFileSync(target, html, "utf8");
        written.push(target);
      }
      expect(html).toContain("<svg");
    }
    if (writeMode) {
      process.stdout.write(`wrote ${written.length} sheets into ${evidenceDirectory}\n`);
    }
  });
});
