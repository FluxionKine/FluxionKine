/**
 * Generates the two Demo D icons on FluxionKine's own 24x24 grid.
 *
 *   node tooling/icons/generate-demo-icons.mjs
 *
 * Requires `npm run build -w @fluxionkine/geometry` first: the self-check parses
 * the generated paths with our own parser (a real smoke test of M2-01/M2-04/
 * M2-05 on hand-authored cubics, not a corpus fixture).
 *
 * Provenance: the geometry below is ours — a "pill" (stadium) of thickness 2
 * with semicircular caps built from four quarter cubics (kappa = 0.5522847498).
 * Nothing here is traced, converted or derived from any reference material;
 * see references/README.md and apps/playground/src/icons/PROVENANCE.md.
 *
 * Output format follows ADR-010's source-file tier: round to 2 decimals, strip
 * trailing zeros, drop the leading zero, `-0` becomes `0`.
 *
 * Grid rules applied (FluxionKine icon spec, internal): viewBox 0 0 24 24, weight
 * 2, safe area 2..22, one <path>, fill="currentColor", only M/L/C/Z, outlines
 * clockwise (positive signedArea in SVG's y-down space).
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const KAPPA = 0.5522847498;
const R = 1; // half of the 2-unit weight

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const at = (centre, radius, theta) => add(centre, [radius * Math.cos(theta), radius * Math.sin(theta)]);
const tangent = (theta) => [-Math.sin(theta), Math.cos(theta)];

function fmt(value) {
  let rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0)) rounded = 0;
  if (rounded === 0) return "0";
  let text = rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  if (text.startsWith("0.")) text = text.slice(1);
  if (text.startsWith("-0.")) text = `-${text.slice(2)}`;
  return text;
}

/** One quarter arc, clockwise in y-down space. */
function quarter(centre, theta0) {
  const theta1 = theta0 + Math.PI / 2;
  const p0 = at(centre, R, theta0);
  const p1 = at(centre, R, theta1);
  const c1 = add(p0, mul(tangent(theta0), KAPPA * R));
  const c2 = sub(p1, mul(tangent(theta1), KAPPA * R));
  return { c1, c2, p1 };
}

/** A stadium centred at `centre`, `length` long, pointing along `angle`. */
function pill(centre, angle, length) {
  const d = [Math.cos(angle), Math.sin(angle)];
  const n = [-Math.sin(angle), Math.cos(angle)];
  const half = length / 2 - R;

  const capEnd = add(centre, mul(d, half));
  const capStart = sub(centre, mul(d, half));

  const A = sub(capStart, mul(n, R));
  const B = sub(capEnd, mul(n, R));
  const D = add(capStart, mul(n, R));

  const thetaB = Math.atan2(-n[1], -n[0]);
  const thetaD = Math.atan2(n[1], n[0]);

  const parts = [`M${fmt(A[0])} ${fmt(A[1])}`, `L${fmt(B[0])} ${fmt(B[1])}`];
  for (const theta of [thetaB, thetaB + Math.PI / 2]) {
    const q = quarter(capEnd, theta);
    parts.push(
      `C${fmt(q.c1[0])} ${fmt(q.c1[1])} ${fmt(q.c2[0])} ${fmt(q.c2[1])} ${fmt(q.p1[0])} ${fmt(q.p1[1])}`,
    );
  }
  parts.push(`L${fmt(D[0])} ${fmt(D[1])}`);
  for (const theta of [thetaD, thetaD + Math.PI / 2]) {
    const q = quarter(capStart, theta);
    parts.push(
      `C${fmt(q.c1[0])} ${fmt(q.c1[1])} ${fmt(q.c2[0])} ${fmt(q.c2[1])} ${fmt(q.p1[0])} ${fmt(q.p1[1])}`,
    );
  }
  parts.push("Z");
  return parts.join(" ");
}

const DEG = Math.PI / 180;

// Menu: three 18-long pills spanning 3..21, centred at y = 6 / 12 / 18.
const menuPath = [pill([12, 6], 0, 18), pill([12, 12], 0, 18), pill([12, 18], 0, 18)].join("\n    ");
// Close: two 17-long pills through the centre at +/-45 degrees; 17 keeps both
// caps inside the 2..22 safe area (tips at 12 +/- 8.5).
const closePath = [
  pill([12, 12], 45 * DEG, 17),
  pill([12, 12], -45 * DEG, 17),
].join("\n    ");

const svg = (title, path) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n  <title>${title}</title>\n  <path fill="currentColor" d="${path}"/>\n</svg>\n`;

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "..", "apps", "playground", "src", "icons");
mkdirSync(outDir, { recursive: true });

const files = { "menu.svg": svg("menu", menuPath), "close.svg": svg("close", closePath) };
for (const [name, contents] of Object.entries(files)) {
  writeFileSync(join(outDir, name), contents, "utf8");
}

// Self-check with our own parser: closed, clockwise, no NaN when resampled,
// and only the allowed command letters.
const geometry = await import("../../packages/geometry/dist/index.js");
const report = [];
for (const [name, contents] of Object.entries(files)) {
  const d = contents.match(/d="([^"]+)"/)[1];
  const shape = geometry.parsePathData(d);
  const areas = shape.contours.map((c) => geometry.signedArea(c));
  const nonFinite = shape.contours.some((c) => {
    const sampled = geometry.resampleContour(c, { samples: 64 });
    for (let i = 0; i < sampled.points.length; i += 1) {
      if (!Number.isFinite(sampled.points[i])) return true;
    }
    return false;
  });
  const letters = [...new Set(d.replace(/[^A-Za-z]/g, "").split(""))].sort().join("");
  report.push({
    icon: name.replace(".svg", ""),
    contours: shape.contours.length,
    closed: shape.contours.every((c) => c.closed),
    clockwise: areas.every((a) => a > 0),
    nonFiniteResample: nonFinite,
    commands: letters,
    bytes: contents.length,
  });
}

console.log(JSON.stringify(report, null, 2));
const failures = report.filter(
  (r) => !r.closed || !r.clockwise || r.nonFiniteResample || r.commands !== "CLMZ",
);
if (failures.length > 0) {
  console.error("icon self-check failed", failures);
  process.exitCode = 1;
}
