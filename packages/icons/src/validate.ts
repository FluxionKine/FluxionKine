/**
 * Icon validator (ADR-014 §8).
 *
 * Eighteen rules, three severities. Two entry points on purpose:
 *
 * - `validateSvgText(text)` reads the serialized file and checks structure,
 *   commands and numbers. It trusts nothing: a hand-edited SVG must fail it.
 * - `validateIcon(icon, options?)` runs the geometry rules using the construct
 *   metadata (each contour's declared role, corner fillets and design anchors),
 *   then folds in the text rules. Roles come from metadata, not from
 *   `classifyContours`, because an overlapping union — the two arms of ✕ — has a
 *   representative point inside the other arm and would be classified as a hole
 *   (ADR-014 D-01). `ink.outlier` is the one set-level rule: `validateSet`
 *   supplies the variant median that an icon cannot know alone.
 *
 * Everything here is pure: no `fs`, no DOM. The preview page runs the same code
 * in the browser, which is the point of keeping the writing to the test file.
 */

import {
  matchContours,
  parsePathData,
  pointInPolygon,
  resampleContour,
  shapeBoundingBox,
  signedArea,
  tokenizePathData,
} from "@fluxionkine/geometry";
import type { Contour, Shape } from "@fluxionkine/geometry";
import { formatNumber } from "@fluxionkine/morph";

import type { ComposedShape, ContourSpec, IconDefinition, Waiver } from "./construct/types";
import { coveredArea } from "./quality";
import { SOURCE_PRECISION, geometryShapeOf, svgOf } from "./write";

export type Severity = "error" | "warning" | "info";

export interface Finding {
  /** Stable rule id, e.g. `"spacing.minimum"`. Tests and reports key on it. */
  readonly rule: string;
  readonly severity: Severity;
  readonly message: string;
  /** Contours the finding is about, by `ContourSpec.name`, when it names any. */
  readonly contours?: readonly string[];
  /** Set when a waiver demoted this finding: which rule, and why. */
  readonly waiver?: { readonly rule: string; readonly reason: string };
}

export interface IconReport {
  readonly id: string;
  readonly findings: readonly Finding[];
  readonly errors: number;
  readonly warnings: number;
  readonly infos: number;
  /** No errors. Warnings never block (ADR-014 §8). */
  readonly ok: boolean;
  /** Findings that raised a warning but were waived (they count as infos). */
  readonly waived: number;
}

/**
 * Set context for the rules that cannot be judged icon by icon.
 *
 * `ink.outlier` compares an icon's covered area with the median of its variant
 * group, so it only runs when `validateSet` (or a caller that measured the
 * median) supplies it. `validateIcon(icon)` alone is still a complete
 * geometry check; the ink rule is documented as set-level.
 */
export interface IconValidationOptions {
  /** Median covered area of the icon's variant group, in user units squared. */
  readonly inkMedian?: number;
}

/**
 * The rules a definition may waive (ADR-014 §9).
 *
 * Exactly the advisory rules of ADR-014 §8: the ones that are always warnings
 * (never errors), so a waiver can never hide something that blocks. Rules that
 * can be an error at their hard limit — the `complexity.*` families, canvas
 * bounds, everything about the serialized text — are deliberately absent.
 */
export const WAIVABLE_RULES: ReadonlySet<string> = new Set([
  "grid.anchors",
  "spacing.minimum",
  "detail.minimum",
  "bounds.safe-area",
  "start.canonical",
  "corner.radius-range",
  "ink.outlier",
]);

/**
 * One link of a declared morph-pair correspondence table (ADR-015 §1).
 *
 * Three states: paired, the source contour disappears, or the target contour
 * appears. A complete table covers both sides exactly once.
 */
export type MorphContourLink =
  | { readonly from: number; readonly to: number }
  | { readonly from: number; readonly to: null }
  | { readonly from: null; readonly to: number };

export interface MorphPair {
  readonly from: string;
  readonly to: string;
  /**
   * Design intent, one link per output contour, in the order the morph should
   * draw them. Passed to `createMorphPlan` as `correspondence`.
   */
  readonly contourMap: readonly MorphContourLink[];
  /**
   * ADR-016 rotation mode for this pair. `"auto"` is declared only on the
   * rotation probes; the bench, the quality gate and the review packet pass it
   * through to `createMorphPlan`.
   */
  readonly rotation?: "none" | "auto";
}

// ── Budgets (spec §4.3) ─────────────────────────────────────────────────────

export const BUDGETS: {
  readonly contours: { readonly target: number; readonly limit: number };
  readonly cubicsPerContour: { readonly target: number; readonly limit: number };
  readonly segmentsTotal: { readonly target: number; readonly limit: number };
} = {
  contours: { target: 6, limit: 10 },
  cubicsPerContour: { target: 12, limit: 24 },
  segmentsTotal: { target: 60, limit: 120 },
};

/** Weight, minimum spacing and minimum feature size in user units (spec §2.2). */
export const MINIMUM_SPACING: number = 2;
export const MINIMUM_FEATURE: number = 2;

/** Sampling used by the geometric rules. */
const SAMPLES: number = 64;

/** Sampling used to locate a contour's topmost point (an extremum, not a vertex). */
const START_SAMPLES: number = 256;

/** Slop for "equal enough" comparisons of coordinates and distances. */
const EPSILON: number = 1e-9;
/** The 64-point approximation under-measures a 2-unit gap by a few hundredths. */
const SPACING_TOLERANCE: number = 0.05;
const FEATURE_TOLERANCE: number = 0.02;

/** A start point may sit up to one stroke weight from the canonical one. */
const START_TOLERANCE: number = 2;

/**
 * Corner-radius ranges, by construct type (ADR-014 revision log, 2026-10-31).
 *
 * One global range is wrong for the set that exists: the frame language is
 * {1, 2}, a polygon's sharp tip caps at 1 so stars do not go blunt, its round
 * lobes may reach 2.6 so hearts do not go square, a reflex vertex is never
 * filleted, and a solid polygon (play) may use 2.5.
 */
export const CORNER_RANGES: {
  readonly frame: readonly number[];
  readonly polygonSharp: number;
  readonly polygonRound: number;
  readonly polygonSolid: number;
} = {
  frame: [1, 2],
  polygonSharp: 1,
  polygonRound: 2.6,
  polygonSolid: 2.5,
};

/** A convex polygon vertex colder than this is a "sharp tip" for the rule. */
export const SHARP_ANGLE_DEGREES: number = 60;

/** A vertex at or above this interior angle is reflex (never filleted). */
export const REFLEX_ANGLE_DEGREES: number = 179.5;

/**
 * An outline icon whose true covered area exceeds this multiple of its
 * variant's median is reported by `ink.outlier`.
 *
 * The multiplier is calibrated against the pilot set: settings (the solid gear)
 * measured 192.50 against a median of 78.6, i.e. 2.45x and the only member
 * above 2x; the runner-up home measured 128.06 (1.63x). Two is therefore the
 * smallest round factor that marks the confirmed outlier, and it still leaves
 * the whole approved set below it (ADR-014 revision log).
 */
export const INK_OUTLIER_FACTOR: number = 2;

/** Stable key for an unordered contour pair. */
function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * `true` when both contours intersect some third contour.
 *
 * That means they are already one silhouette through a connecting stroke, so
 * their mutual distance is the connecting stroke's width rather than a gap a
 * viewer could see (ADR-014 §8 rule 10).
 */
function joinedThrough(a: number, b: number, count: number, touching: ReadonlySet<string>): boolean {
  for (let index = 0; index < count; index += 1) {
    if (index === a || index === b) {
      continue;
    }
    if (touching.has(pairKey(a, index)) && touching.has(pairKey(b, index))) {
      return true;
    }
  }
  return false;
}

// ── Small polygon helpers ───────────────────────────────────────────────────

interface Poly {
  readonly points: Float64Array;
  readonly count: number;
}

function polyOf(contour: Contour): Poly {
  const sampled = resampleContour(contour, { samples: SAMPLES });
  return { points: sampled.points, count: SAMPLES };
}

function px(poly: Poly, index: number): number {
  return poly.points[index * 2] ?? 0;
}

function py(poly: Poly, index: number): number {
  return poly.points[index * 2 + 1] ?? 0;
}

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(ax: number, ay: number, bx: number, by: number, pxv: number, pyv: number): boolean {
  return (
    Math.min(ax, bx) - EPSILON <= pxv &&
    pxv <= Math.max(ax, bx) + EPSILON &&
    Math.min(ay, by) - EPSILON <= pyv &&
    pyv <= Math.max(ay, by) + EPSILON
  );
}

/** `true` when the two segments share at least one point. */
function segmentsTouch(
  a0x: number,
  a0y: number,
  a1x: number,
  a1y: number,
  b0x: number,
  b0y: number,
  b1x: number,
  b1y: number,
): boolean {
  const d1 = orientation(a0x, a0y, a1x, a1y, b0x, b0y);
  const d2 = orientation(a0x, a0y, a1x, a1y, b1x, b1y);
  const d3 = orientation(b0x, b0y, b1x, b1y, a0x, a0y);
  const d4 = orientation(b0x, b0y, b1x, b1y, a1x, a1y);

  if (((d1 > EPSILON && d2 < -EPSILON) || (d1 < -EPSILON && d2 > EPSILON)) &&
      ((d3 > EPSILON && d4 < -EPSILON) || (d3 < -EPSILON && d4 > EPSILON))) {
    return true;
  }
  if (Math.abs(d1) <= EPSILON && onSegment(a0x, a0y, a1x, a1y, b0x, b0y)) {
    return true;
  }
  if (Math.abs(d2) <= EPSILON && onSegment(a0x, a0y, a1x, a1y, b1x, b1y)) {
    return true;
  }
  if (Math.abs(d3) <= EPSILON && onSegment(b0x, b0y, b1x, b1y, a0x, a0y)) {
    return true;
  }
  if (Math.abs(d4) <= EPSILON && onSegment(b0x, b0y, b1x, b1y, a1x, a1y)) {
    return true;
  }
  return false;
}

/** Minimum distance between a point and a segment. */
function pointSegmentDistance(
  pxv: number,
  pyv: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (!(lengthSquared > 0)) {
    return Math.hypot(pxv - ax, pyv - ay);
  }
  const t = Math.min(1, Math.max(0, ((pxv - ax) * dx + (pyv - ay) * dy) / lengthSquared));
  return Math.hypot(pxv - (ax + dx * t), pyv - (ay + dy * t));
}

/** Minimum distance between two closed polylines. */
function polylineDistance(a: Poly, b: Poly): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < a.count; i += 1) {
    const ax = px(a, i);
    const ay = py(a, i);
    for (let j = 0; j < b.count; j += 1) {
      const k = (j + 1) % b.count;
      best = Math.min(best, pointSegmentDistance(ax, ay, px(b, j), py(b, j), px(b, k), py(b, k)));
    }
  }
  for (let j = 0; j < b.count; j += 1) {
    const bx = px(b, j);
    const by = py(b, j);
    for (let i = 0; i < a.count; i += 1) {
      const k = (i + 1) % a.count;
      best = Math.min(best, pointSegmentDistance(bx, by, px(a, i), py(a, i), px(a, k), py(a, k)));
    }
  }
  return best;
}

/** `true` when any edge of one polyline meets any edge of the other. */
function polylinesIntersect(a: Poly, b: Poly): boolean {
  for (let i = 0; i < a.count; i += 1) {
    const i2 = (i + 1) % a.count;
    for (let j = 0; j < b.count; j += 1) {
      const j2 = (j + 1) % b.count;
      if (
        segmentsTouch(
          px(a, i),
          py(a, i),
          px(a, i2),
          py(a, i2),
          px(b, j),
          py(b, j),
          px(b, j2),
          py(b, j2),
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

/** `true` when a polyline crosses itself. Adjacent edges are not compared. */
function selfIntersects(poly: Poly): boolean {
  for (let i = 0; i < poly.count; i += 1) {
    const i2 = (i + 1) % poly.count;
    for (let j = i + 1; j < poly.count; j += 1) {
      const j2 = (j + 1) % poly.count;
      const adjacent = i2 === j || j2 === i || i === j;
      if (adjacent) {
        continue;
      }
      if (
        segmentsTouch(
          px(poly, i),
          py(poly, i),
          px(poly, i2),
          py(poly, i2),
          px(poly, j),
          py(poly, j),
          px(poly, j2),
          py(poly, j2),
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

/** Every vertex of `inner` lies inside `outer`'s polygon. */
function containsPolyline(outer: Poly, inner: Poly): boolean {
  for (let index = 0; index < inner.count; index += 1) {
    if (!pointInPolygon(px(inner, index), py(inner, index), outer.points)) {
      return false;
    }
  }
  return true;
}

/**
 * Local width at a boundary point, measured inward along the normal.
 *
 * The first boundary crossing along the inward normal is the local thickness:
 * 2 for a 2-unit stroke, smaller for a sliver, larger across the body of a solid
 * shape. Sharp convex corners make this small by construction — that is the
 * "protrusion thinner than 2" the spec §2.2 forbids, so it is reported, once per
 * contour, with the measured value.
 */
function minimumLocalWidth(spec: ContourSpec, poly: Poly): number {
  const inwardSign = spec.role === "outer" ? 1 : -1;
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index < poly.count; index += 1) {
    const previous = (index + poly.count - 1) % poly.count;
    const next = (index + 1) % poly.count;
    const tangentX = px(poly, next) - px(poly, previous);
    const tangentY = py(poly, next) - py(poly, previous);
    const length = Math.hypot(tangentX, tangentY);
    if (!(length > 0)) {
      continue;
    }
    // Clockwise outer contours keep the interior on their right.
    const normalX = (-tangentY / length) * inwardSign;
    const normalY = (tangentX / length) * inwardSign;
    const originX = px(poly, index);
    const originY = py(poly, index);

    for (let edge = 0; edge < poly.count; edge += 1) {
      if (edge === index || edge === previous) {
        continue;
      }
      const edgeEnd = (edge + 1) % poly.count;
      const ax = px(poly, edge);
      const ay = py(poly, edge);
      const bx = px(poly, edgeEnd);
      const by = py(poly, edgeEnd);
      const hit = raySegmentDistance(originX, originY, normalX, normalY, ax, ay, bx, by);
      if (hit !== null && hit < best) {
        best = hit;
      }
    }
  }
  return best;
}

/** Distance along a unit ray to its first intersection with a segment. */
function raySegmentDistance(
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number | null {
  const edgeX = bx - ax;
  const edgeY = by - ay;
  const denominator = dirX * edgeY - dirY * edgeX;
  if (Math.abs(denominator) < 1e-12) {
    return null;
  }
  const t = ((ax - originX) * edgeY - (ay - originY) * edgeX) / denominator;
  const u = ((ax - originX) * dirY - (ay - originY) * dirX) / denominator;
  if (t <= 1e-6 || u < -1e-9 || u > 1 + 1e-9) {
    return null;
  }
  return t;
}

// ── SVG document checks (rules 1–3) ────────────────────────────────────────

const SVG_NAMESPACE: string = "http://www.w3.org/2000/svg";
const VIEW_BOX: string = "0 0 24 24";
const ROOT_ATTRIBUTES: ReadonlySet<string> = new Set(["xmlns", "viewBox", "role", "aria-hidden"]);
const PATH_ATTRIBUTES: ReadonlySet<string> = new Set(["fill", "d"]);
const ALLOWED_ELEMENTS: ReadonlySet<string> = new Set(["svg", "title", "path"]);

interface Tag {
  readonly name: string;
  readonly attributes: Record<string, string>;
  readonly selfClosing: boolean;
  readonly closing: boolean;
}

const TAG_PATTERN: RegExp =
  /<(\/?)([A-Za-z][A-Za-z0-9:_-]*)((?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*\s*=\s*"[^"]*")*)\s*(\/?)>/g;
const ATTRIBUTE_PATTERN: RegExp = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*"([^"]*)"/g;

function parseTags(text: string): Tag[] {
  const tags: Tag[] = [];
  TAG_PATTERN.lastIndex = 0;
  let match = TAG_PATTERN.exec(text);
  while (match !== null) {
    const attributes: Record<string, string> = {};
    const attributeText = match[3] ?? "";
    ATTRIBUTE_PATTERN.lastIndex = 0;
    let attribute = ATTRIBUTE_PATTERN.exec(attributeText);
    while (attribute !== null) {
      attributes[attribute[1] ?? ""] = attribute[2] ?? "";
      attribute = ATTRIBUTE_PATTERN.exec(attributeText);
    }
    tags.push({
      name: match[2] ?? "",
      attributes,
      selfClosing: (match[4] ?? "") === "/",
      closing: (match[1] ?? "") === "/",
    });
    match = TAG_PATTERN.exec(text);
  }
  return tags;
}

/** Rules 1–3: root element, allowed children and attributes, commands, numbers. */
export function validateSvgText(svg: string): Finding[] {
  const findings: Finding[] = [];
  const error = (rule: string, message: string): void => {
    findings.push({ rule, severity: "error", message });
  };

  if (/<!--/.test(svg)) {
    error("svg.document", "comments are not allowed (spec §3.2)");
  }
  if (/<!DOCTYPE/i.test(svg) || /<\?xml/i.test(svg)) {
    error("svg.document", "XML declaration / DOCTYPE are not allowed (spec §3.2)");
  }

  const tags = parseTags(svg);
  const first = tags[0];
  if (first === undefined || first.name !== "svg" || first.closing) {
    error("svg.document", "the root element must be <svg>");
    return findings;
  }
  if (tags.length < 2 || tags[tags.length - 1]?.name !== "svg" || tags[tags.length - 1]?.closing !== true) {
    error("svg.document", "the root element is not closed");
  }

  for (const tag of tags) {
    if (!ALLOWED_ELEMENTS.has(tag.name)) {
      error("svg.elements", `element <${tag.name}> is not allowed (spec §3.1)`);
    }
  }

  for (const [name, value] of Object.entries(first.attributes)) {
    if (!ROOT_ATTRIBUTES.has(name)) {
      error("svg.attributes", `<svg> may not carry "${name}" (spec §3.1)`);
    }
    if (name === "viewBox" && value !== VIEW_BOX) {
      error("svg.attributes", `viewBox must be "${VIEW_BOX}", found "${value}"`);
    }
    if (name === "xmlns" && value !== SVG_NAMESPACE) {
      error("svg.attributes", `xmlns must be "${SVG_NAMESPACE}", found "${value}"`);
    }
  }
  if (first.attributes["viewBox"] === undefined) {
    error("svg.attributes", 'missing viewBox="0 0 24 24"');
  }
  if (first.attributes["xmlns"] === undefined) {
    error("svg.attributes", "missing xmlns");
  }

  const paths = tags.filter((tag) => tag.name === "path" && !tag.closing);
  if (paths.length !== 1) {
    error("svg.attributes", `expected exactly one <path>, found ${paths.length} (spec §3.1)`);
  }
  const titles = tags.filter((tag) => tag.name === "title" && !tag.closing);
  if (titles.length > 1) {
    error("svg.attributes", `expected at most one <title>, found ${titles.length}`);
  }

  const body = paths[0];
  const d = body?.attributes["d"];
  if (body !== undefined) {
    for (const [name, value] of Object.entries(body.attributes)) {
      if (!PATH_ATTRIBUTES.has(name)) {
        error("svg.attributes", `<path> may not carry "${name}" (spec §3.2)`);
      }
      if (name === "fill" && value !== "currentColor") {
        error("svg.attributes", `<path fill> must be "currentColor", found "${value}"`);
      }
    }
    if (body.attributes["fill"] === undefined) {
      error("svg.attributes", '<path> is missing fill="currentColor"');
    }
  }
  if (d === undefined || d.length === 0) {
    error("svg.attributes", "<path> has no d attribute");
    return findings;
  }

  findings.push(...validatePathDataText(d));
  return findings;
}

/** Rules 2–3 on a bare `d` string. */
export function validatePathDataText(d: string): Finding[] {
  const findings: Finding[] = [];
  const tokens = tokenizePathData(d);

  for (const token of tokens) {
    if (token.kind !== "command") {
      continue;
    }
    if (token.command !== token.command.toUpperCase()) {
      findings.push({
        rule: "path.commands",
        severity: "error",
        message: `relative command "${token.command}" (only absolute M L C Z are written, ADR-014 D-02)`,
      });
    } else if (!"MLCZ".includes(token.command)) {
      findings.push({
        rule: "path.commands",
        severity: "error",
        message: `command "${token.command}" is not emitted (only M L C Z, ADR-014 D-02)`,
      });
    }
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === undefined || token.kind !== "number") {
      continue;
    }
    const raw = rawNumberOf(d, token.position);
    const canonical = formatNumber(token.value, SOURCE_PRECISION);
    if (raw !== canonical) {
      findings.push({
        rule: "path.precision",
        severity: "error",
        message: `"${raw}" is not the canonical source-tier form (expected "${canonical}", ADR-010 §2)`,
      });
    }
  }

  return findings;
}

/** The source text of the number that starts at `position`. */
function rawNumberOf(d: string, position: number): string {
  const slice = d.slice(position);
  const match = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(slice);
  return match === null ? "" : match[0];
}

// ── Geometry checks (rules 4–14) ───────────────────────────────────────────

interface Pairing {
  readonly a: number;
  readonly b: number;
  readonly intersect: boolean;
  readonly distance: number;
}

function analysePairs(contours: readonly ContourSpec[], polys: readonly Poly[]): Pairing[] {
  const pairs: Pairing[] = [];
  for (let a = 0; a < contours.length; a += 1) {
    for (let b = a + 1; b < contours.length; b += 1) {
      const polyA = polys[a];
      const polyB = polys[b];
      if (polyA === undefined || polyB === undefined) {
        continue;
      }
      const intersect = polylinesIntersect(polyA, polyB);
      pairs.push({
        a,
        b,
        intersect,
        distance: intersect ? 0 : polylineDistance(polyA, polyB),
      });
    }
  }
  return pairs;
}

/**
 * Every rule that needs the construct metadata plus the generated SVG.
 *
 * @param icon a complete icon definition (contours, roles, anchors, id)
 * @param options set context for `ink.outlier`; omit to run the icon-local rules
 * @throws {RangeError} when the geometry is unparsable — that would make every
 *   later rule meaningless, so it is a throw, not a finding.
 */
export function validateIcon(
  icon: IconDefinition,
  options?: IconValidationOptions,
): IconReport {
  const findings: Finding[] = [];
  const add = (
    rule: string,
    severity: Severity,
    message: string,
    about?: readonly string[],
  ): void => {
    findings.push(
      about === undefined ? { rule, severity, message } : { rule, severity, message, contours: about },
    );
  };

  const svg = svgOf(icon);
  findings.push(...validateSvgText(svg));

  const shape = geometryShapeOf(icon) as Shape;
  const contours = icon.contours;

  // Rule 4: anchors on the 0.5 grid. One finding per anchor, not per coordinate.
  for (const spec of contours) {
    for (const anchor of spec.anchors) {
      const onGrid = anchor.every((value) => Math.abs(value * 2 - Math.round(value * 2)) <= 1e-6);
      if (!onGrid) {
        add(
          "grid.anchors",
          "warning",
          `${spec.name}: design key (${round(anchor[0])}, ${round(anchor[1])}) is off the 0.5 grid (ADR-014 D-03)`,
          [spec.name],
        );
      }
    }
  }

  // Rules 5–6: closure, zero-length segments, winding versus role.
  contours.forEach((spec) => {
    const contour = spec.contour;
    if (!contour.closed) {
      add("path.closure", "error", `${spec.name}: sub-path is not closed`);
    }
    if (contour.degenerate) {
      add("path.closure", "error", `${spec.name}: sub-path carries no drawable geometry`);
    }
    let previous: readonly [number, number] | null = null;
    contour.segments.forEach((segment, segmentIndex) => {
      if (segment.type === "Z") {
        return;
      }
      const sameEndpoint =
        previous !== null && segment.to[0] === previous[0] && segment.to[1] === previous[1];
      if (sameEndpoint) {
        const flatCubic =
          segment.type === "C" &&
          segment.c1[0] === segment.to[0] &&
          segment.c1[1] === segment.to[1] &&
          segment.c2[0] === segment.to[0] &&
          segment.c2[1] === segment.to[1];
        if (segment.type === "L" || flatCubic) {
          add(
            "path.duplicate",
            "error",
            `${spec.name}: zero-length segment at index ${segmentIndex}`,
          );
        }
      }
      previous = segment.to;
    });

    const area = signedArea(contour);
    if (spec.role === "outer" && !(area > 0)) {
      add(
        "winding.role",
        "error",
        `${spec.name}: declared outer but signedArea is ${area.toFixed(3)} (must be > 0)`,
      );
    }
    if (spec.role === "hole" && !(area < 0)) {
      add(
        "winding.role",
        "error",
        `${spec.name}: declared hole but signedArea is ${area.toFixed(3)} (must be < 0)`,
      );
    }
  });

  // Rule 7: no self-intersection within one contour.
  const polys = contours.map((spec) => polyOf(spec.contour));
  contours.forEach((spec, index) => {
    const poly = polys[index];
    if (poly !== undefined && selfIntersects(poly)) {
      add("path.self-intersection", "error", `${spec.name}: contour crosses itself (spec §5.3)`);
    }
  });

  // Rule 8a: every hole sits inside some outer contour.
  const parentOf: number[] = contours.map(() => -1);
  contours.forEach((spec, index) => {
    if (spec.role !== "hole") {
      return;
    }
    const poly = polys[index];
    if (poly === undefined) {
      return;
    }
    const parent = contours.findIndex((candidate, other) => {
      const candidatePoly = polys[other];
      return (
        other !== index &&
        candidate.role === "outer" &&
        candidatePoly !== undefined &&
        containsPolyline(candidatePoly, poly)
      );
    });
    parentOf[index] = parent;
    if (parent < 0) {
      add("hole.containment", "error", `${spec.name}: hole is not inside any outer contour (ADR-014 D-01)`);
    }
  });

  const pairs = analysePairs(contours, polys);
  const touching = new Set<string>();
  for (const pair of pairs) {
    if (pair.intersect) {
      touching.add(pairKey(pair.a, pair.b));
    }
  }

  // Rules 8b–10: hole containment, union overlaps, minimum spacing.
  for (const pair of pairs) {
    const a = contours[pair.a];
    const b = contours[pair.b];
    if (a === undefined || b === undefined) {
      continue;
    }
    if (pair.intersect) {
      if (a.role === "hole" || b.role === "hole") {
        add(
          "hole.containment",
          "error",
          `${a.name} and ${b.name} overlap partially; a hole must sit strictly inside an outer contour (ADR-014 D-01)`,
        );
      } else {
        add("union.overlap", "info", `${a.name} and ${b.name} overlap: filled as a union (ADR-014 D-01)`, [
          a.name,
          b.name,
        ]);
      }
      continue;
    }

    // A contour that merges into another contour's stroke is inside that
    // stroke by construction, so its distance to the stroke's *hole* is an
    // artefact of storing a stroke as outer + hole. The stroke thickness is
    // measured by the outer/hole pair instead.
    const holeIndex = a.role === "hole" ? pair.a : b.role === "hole" ? pair.b : -1;
    if (holeIndex >= 0) {
      const parent = parentOf[holeIndex] ?? -1;
      const other = holeIndex === pair.a ? pair.b : pair.a;
      if (parent >= 0 && (other === parent || touching.has(pairKey(parent, other)))) {
        continue;
      }
    }

    // Same idea one step out: two contours that both merge into a third are one
    // silhouette (handle → lid → body on `trash`, dome → lip → clapper on
    // `bell`). Measuring across the connecting stroke reports the stroke width,
    // not a gap.
    if (joinedThrough(pair.a, pair.b, contours.length, touching)) {
      continue;
    }

    if (pair.distance < MINIMUM_SPACING - SPACING_TOLERANCE) {
      add(
        "spacing.minimum",
        "warning",
        `${a.name} and ${b.name} are ${pair.distance.toFixed(2)} apart (spec §5.2 asks for >= ${MINIMUM_SPACING})`,
        [a.name, b.name],
      );
    }
  }

  // Rule 11: minimum feature width.
  contours.forEach((spec, index) => {
    const poly = polys[index];
    if (poly === undefined) {
      return;
    }
    const width = minimumLocalWidth(spec, poly);
    if (Number.isFinite(width) && width < MINIMUM_FEATURE - FEATURE_TOLERANCE) {
      add(
        "detail.minimum",
        "warning",
        `${spec.name}: thinnest measured feature is ${width.toFixed(2)} (spec §2.2 asks for >= ${MINIMUM_FEATURE})`,
        [spec.name],
      );
    }
  });

  // Rule 12: complexity budgets.
  if (contours.length > BUDGETS.contours.limit) {
    add("complexity.contours", "error", `${contours.length} contours exceeds the hard limit of ${BUDGETS.contours.limit}`);
  } else if (contours.length > BUDGETS.contours.target) {
    add("complexity.contours", "warning", `${contours.length} contours exceeds the target of ${BUDGETS.contours.target}`);
  }

  let totalSegments = 0;
  for (const spec of contours) {
    let cubics = 0;
    for (const segment of spec.contour.segments) {
      if (segment.type === "C") {
        cubics += 1;
      }
    }
    totalSegments += spec.contour.segments.length;
    if (cubics > BUDGETS.cubicsPerContour.limit) {
      add("complexity.cubics", "error", `${spec.name}: ${cubics} cubics exceeds the hard limit of ${BUDGETS.cubicsPerContour.limit}`);
    } else if (cubics > BUDGETS.cubicsPerContour.target) {
      add("complexity.cubics", "warning", `${spec.name}: ${cubics} cubics exceeds the target of ${BUDGETS.cubicsPerContour.target}`);
    }
  }
  if (totalSegments > BUDGETS.segmentsTotal.limit) {
    add("complexity.segments", "error", `${totalSegments} segments exceeds the hard limit of ${BUDGETS.segmentsTotal.limit}`);
  } else if (totalSegments > BUDGETS.segmentsTotal.target) {
    add("complexity.segments", "warning", `${totalSegments} segments exceeds the target of ${BUDGETS.segmentsTotal.target}`);
  }

  // Rule 13: canvas and safe area.
  const box = shapeBoundingBox(shape);
  const outsideCanvas = box.minX < 0 || box.minY < 0 || box.maxX > 24 || box.maxY > 24;
  const outsideSafe = box.minX < 1.5 || box.minY < 1.5 || box.maxX > 22.5 || box.maxY > 22.5;
  if (outsideCanvas) {
    add(
      "bounds.canvas",
      "error",
      `bounding box [${box.minX.toFixed(2)}, ${box.minY.toFixed(2)}, ${box.maxX.toFixed(2)}, ${box.maxY.toFixed(2)}] leaves the 24x24 canvas`,
    );
  } else if (outsideSafe) {
    add(
      "bounds.safe-area",
      "warning",
      `bounding box [${box.minX.toFixed(2)}, ${box.minY.toFixed(2)}, ${box.maxX.toFixed(2)}, ${box.maxY.toFixed(2)}] leaves the 2..22 safe area by more than the 0.5 sharp-corner allowance`,
    );
  } else if (box.minX < 2 || box.minY < 2 || box.maxX > 22 || box.maxY > 22) {
    add("bounds.safe-area", "info", "sharp corners use the 0.5 safe-area allowance (spec §2.2)");
  }

  // Rule 14: canonical start point. Measured on a denser resample than the
  // other rules, because the answer is an extremum (a cap apex, not a vertex).
  contours.forEach((spec) => {
    const dense = resampleContour(spec.contour, { samples: START_SAMPLES });
    const canonical = canonicalStart(dense.points);
    const first = spec.contour.segments[0];
    if (first === undefined || first.type !== "M" || canonical === null) {
      return;
    }
    const drift = Math.hypot(first.to[0] - canonical[0], first.to[1] - canonical[1]);
    if (drift > START_TOLERANCE) {
      add(
        "start.canonical",
        "warning",
        `${spec.name}: starts at (${round(first.to[0])}, ${round(first.to[1])}); the topmost-leftmost point is ${drift.toFixed(2)} away (ADR-014 D-04)`,
        [spec.name],
      );
    }
  });

  // Rule 17: corner fillets by construct type (ADR-014 §8).
  contours.forEach((spec) => {
    const corner = spec.corner;
    if (corner === undefined) {
      return;
    }
    corner.radii.forEach((radius, index) => {
      const angle = corner.angles[index];
      if (corner.kind === "frame") {
        if (!CORNER_RANGES.frame.some((allowed) => Math.abs(allowed - radius) <= EPSILON)) {
          add(
            "corner.radius-range",
            "warning",
            `${spec.name}: frame corner radius ${round(radius)} is outside {${CORNER_RANGES.frame.join(", ")}} (ADR-014 §8 rule 17)`,
            [spec.name],
          );
        }
        return;
      }
      if (corner.solid === true) {
        if (radius > CORNER_RANGES.polygonSolid + EPSILON) {
          add(
            "corner.radius-range",
            "warning",
            `${spec.name}: solid polygon fillet ${round(radius)} exceeds ${CORNER_RANGES.polygonSolid} at vertex ${index} (ADR-014 §8 rule 17)`,
            [spec.name],
          );
        }
        return;
      }
      if (angle !== undefined && angle >= REFLEX_ANGLE_DEGREES) {
        if (radius > EPSILON) {
          add(
            "corner.radius-range",
            "warning",
            `${spec.name}: reflex vertex ${index} (${round(angle)} degrees) must stay sharp, fillet is ${round(radius)} (ADR-014 §8 rule 17)`,
            [spec.name],
          );
        }
        return;
      }
      // A hole is the ink's concave boundary: its sharpest point is a notch in
      // the mark, not a tip of the mark, so the round-lobe cap applies.
      if (spec.role === "outer" && angle !== undefined && angle < SHARP_ANGLE_DEGREES) {
        if (radius > CORNER_RANGES.polygonSharp + EPSILON) {
          add(
            "corner.radius-range",
            "warning",
            `${spec.name}: sharp tip ${index} (${round(angle)} degrees) fillet ${round(radius)} exceeds ${CORNER_RANGES.polygonSharp} (ADR-014 §8 rule 17)`,
            [spec.name],
          );
        }
        return;
      }
      if (radius > CORNER_RANGES.polygonRound + EPSILON) {
        add(
          "corner.radius-range",
          "warning",
          `${spec.name}: round-lobe fillet ${round(radius)} at vertex ${index} exceeds ${CORNER_RANGES.polygonRound} (ADR-014 §8 rule 17)`,
          [spec.name],
        );
      }
    });
  });

  // Rule 18: ink outlier against the variant group's median. Set-level: the
  // median is supplied by `validateSet`, because an icon cannot know its peers.
  if (options?.inkMedian !== undefined && options.inkMedian > 0) {
    const area = coveredArea(geometryShapeOf(icon) as Shape);
    if (area > options.inkMedian * INK_OUTLIER_FACTOR) {
      add(
        "ink.outlier",
        "warning",
        `${round(area)} square units of ink is ${(area / options.inkMedian).toFixed(2)}x the ${round(options.inkMedian)} median of the ${icon.variant ?? "outline"} set (ADR-014 §8 rule 18)`,
      );
    }
  }

  const waivers = applyWaivers(icon, new Set(contours.map((spec) => spec.name)), findings);
  return reportOf(icon.id, waivers.findings, waivers.waived);
}

/** Median of a non-empty list, in user units squared; `0` for an empty list. */
export function inkMedianOf(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[middle] ?? 0;
  }
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** Counts and packages a finding list into a report. */
function reportOf(id: string, findings: readonly Finding[], waived = 0): IconReport {
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.filter((finding) => finding.severity === "warning").length;
  const infos = findings.filter((finding) => finding.severity === "info").length;
  return { id, findings, errors, warnings, infos, ok: errors === 0, waived };
}

interface WaivedFindings {
  readonly findings: readonly Finding[];
  readonly waived: number;
}

/**
 * Applies a definition's explicit waivers (ADR-014 §9).
 *
 * A waiver turns a `warning` into an `info` carrying the reason, so the report
 * keeps the finding and the justification while the warning count drops to
 * zero. The waiver list is validated in the same pass, because a stale or
 * over-broad waiver is exactly the kind of noise this is meant to remove:
 *
 * - a rule outside `WAIVABLE_RULES` (i.e. anything that can be an error) is an
 *   error, never a silent no-op;
 * - a blank reason is an error;
 * - an unknown `contour` name is an error;
 * - a waiver that matches no finding is a warning.
 *
 * Only `warning` findings are ever demoted, so even a hand-written definition
 * that managed to name an error rule cannot waive an error.
 */
function applyWaivers(
  icon: IconDefinition,
  contourNames: ReadonlySet<string>,
  findings: readonly Finding[],
): WaivedFindings {
  const waivers: readonly Waiver[] = icon.waivers ?? [];
  const invalid = new Set<number>();
  const definitionFindings: Finding[] = [];

  waivers.forEach((waiver, index) => {
    if (!WAIVABLE_RULES.has(waiver.rule)) {
      invalid.add(index);
      definitionFindings.push({
        rule: "waiver.rule",
        severity: "error",
        message: `waivers[${index}]: "${waiver.rule}" cannot be waived; only the advisory rules can (ADR-014 §9)`,
      });
      return;
    }
    if (waiver.reason.trim().length === 0) {
      invalid.add(index);
      definitionFindings.push({
        rule: "waiver.reason",
        severity: "error",
        message: `waivers[${index}]: the reason must not be empty (ADR-014 §9)`,
      });
    }
    if (waiver.contour !== undefined && !contourNames.has(waiver.contour)) {
      invalid.add(index);
      definitionFindings.push({
        rule: "waiver.contour",
        severity: "error",
        message: `waivers[${index}]: no contour named "${waiver.contour}" (ADR-014 §9)`,
      });
    }
  });

  const used = new Set<Waiver>();
  const resolved: Finding[] = [];
  let waived = 0;

  for (const finding of findings) {
    let matched: Waiver | undefined;
    if (finding.severity === "warning") {
      for (let index = 0; index < waivers.length; index += 1) {
        const candidate = waivers[index];
        if (candidate === undefined || invalid.has(index)) {
          continue;
        }
        if (candidate.rule !== finding.rule) {
          continue;
        }
        if (candidate.contour !== undefined && finding.contours?.includes(candidate.contour) !== true) {
          continue;
        }
        matched = candidate;
        used.add(candidate);
        break;
      }
    }
    if (matched === undefined) {
      resolved.push(finding);
      continue;
    }
    waived += 1;
    resolved.push({
      ...finding,
      severity: "info",
      message: `${finding.message} [waived: ${matched.reason}]`,
      waiver: { rule: matched.rule, reason: matched.reason },
    });
  }

  waivers.forEach((waiver, index) => {
    if (invalid.has(index) || used.has(waiver)) {
      return;
    }
    definitionFindings.push({
      rule: "waiver.unused",
      severity: "warning",
      message: `waivers[${index}] (${waiver.rule}${waiver.contour === undefined ? "" : ` on ${waiver.contour}`}) matches no finding`,
    });
  });

  return { findings: [...resolved, ...definitionFindings], waived };
}

function round(value: number): string {
  return formatNumber(value, SOURCE_PRECISION);
}

/** Topmost point of the sampled contour, leftmost on ties. */
function canonicalStart(points: Float64Array): readonly [number, number] | null {
  const count = Math.floor(points.length / 2);
  let bestY = Number.POSITIVE_INFINITY;
  let bestX = Number.POSITIVE_INFINITY;
  for (let index = 0; index < count; index += 1) {
    const x = points[index * 2] ?? 0;
    const y = points[index * 2 + 1] ?? 0;
    if (y < bestY - 1e-9 || (Math.abs(y - bestY) <= 1e-9 && x < bestX)) {
      bestY = y;
      bestX = x;
    }
  }
  return Number.isFinite(bestY) ? [bestX, bestY] : null;
}

// ── Morph pairs (rules 15–16) ──────────────────────────────────────────────

/**
 * Rule 15: the correspondence table is complete on **both** sides — every source
 * contour exactly once (paired or disappearing), every target contour exactly
 * once (paired or appearing). Rule 16: it agrees with what `matchContours`
 * actually pairs; disagreement is **info** since ADR-015, because the declared
 * table is now authoritative and the matcher only a reference.
 *
 * The table is also the plan's input (`correspondence`), so a table that passes
 * here is exactly a table `createMorphPlan` accepts.
 */
export function validateMorphPair(
  pair: MorphPair,
  from: IconDefinition,
  to: IconDefinition,
): Finding[] {
  const findings: Finding[] = [];
  const add = (rule: string, severity: Severity, message: string): void => {
    findings.push({ rule, severity, message });
  };

  const seenFrom = new Set<number>();
  const seenTo = new Set<number>();
  pair.contourMap.forEach((link, index) => {
    if (link.from !== null) {
      const fromIndex = link.from;
      if (!Number.isInteger(fromIndex) || fromIndex < 0 || fromIndex >= from.contours.length) {
        add(
          "morph.contour-map",
          "error",
          `${pair.from} -> ${pair.to}: link ${index} maps from index ${String(fromIndex)}, outside 0..${String(from.contours.length - 1)}`,
        );
      } else if (seenFrom.has(fromIndex)) {
        add("morph.contour-map", "error", `${pair.from} -> ${pair.to}: contour ${fromIndex} is mapped twice`);
      } else {
        seenFrom.add(fromIndex);
      }
    }

    if (link.to !== null) {
      const toIndex = link.to;
      if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= to.contours.length) {
        add(
          "morph.contour-map",
          "error",
          `${pair.from} -> ${pair.to}: link ${index} maps to index ${String(toIndex)}, outside 0..${String(to.contours.length - 1)}`,
        );
      } else if (seenTo.has(toIndex)) {
        add("morph.contour-map", "error", `${pair.from} -> ${pair.to}: target ${toIndex} is claimed twice`);
      } else {
        seenTo.add(toIndex);
      }
    }
  });

  for (let index = 0; index < from.contours.length; index += 1) {
    if (!seenFrom.has(index)) {
      add(
        "morph.contour-map",
        "error",
        `${pair.from} -> ${pair.to}: contour ${index} has no entry (spec §5.1)`,
      );
    }
  }
  for (let index = 0; index < to.contours.length; index += 1) {
    if (!seenTo.has(index)) {
      add(
        "morph.contour-map",
        "error",
        `${pair.from} -> ${pair.to}: target contour ${index} has no entry, so it would appear unannounced (spec §5.1)`,
      );
    }
  }

  const result = matchContours(geometryShapeOf(from) as Shape, geometryShapeOf(to) as Shape);
  const expected = new Map<number, number | null>();
  for (let index = 0; index < from.contours.length; index += 1) {
    expected.set(index, null);
  }
  for (const match of result.matches) {
    expected.set(match.from, match.to);
  }
  const declared = new Map<number, number | null>();
  for (const link of pair.contourMap) {
    if (link.from !== null) {
      declared.set(link.from, link.to);
    }
  }
  const conflicts: string[] = [];
  for (const [fromIndex, expectedTo] of expected) {
    const declaredTo = declared.get(fromIndex) ?? null;
    if (declaredTo !== expectedTo) {
      conflicts.push(`#${fromIndex}: declared ${declaredTo ?? "null"}, matched ${expectedTo ?? "null"}`);
    }
  }
  if (conflicts.length > 0) {
    add(
      "morph.match-agreement",
      "info",
      `${pair.from} -> ${pair.to}: contourMap disagrees with matchContours (${conflicts.join("; ")}) — the table is authoritative (ADR-015)`,
    );
  }

  return findings;
}

/** Convenience for reports: validate a whole set plus its morph pairs. */
export function validateSet(
  icons: readonly IconDefinition[],
  pairs: readonly MorphPair[],
): { readonly reports: readonly IconReport[]; readonly pairFindings: readonly Finding[] } {
  // Ink is judged per variant group: outline and solid are separate families
  // (ADR-014 §8 rule 18), so a solid icon is not compared with stroked ones.
  const areas = new Map<string, number[]>();
  for (const icon of icons) {
    const variant = icon.variant ?? "outline";
    const bucket = areas.get(variant) ?? [];
    bucket.push(coveredArea(geometryShapeOf(icon) as Shape));
    areas.set(variant, bucket);
  }
  const medians = new Map<string, number>(
    [...areas.entries()].map(([variant, values]) => [variant, inkMedianOf(values)]),
  );

  const reports = icons.map((icon) =>
    validateIcon(icon, { inkMedian: medians.get(icon.variant ?? "outline") ?? 0 }),
  );
  const byId = new Map(icons.map((icon) => [icon.id, icon]));
  const pairFindings: Finding[] = [];
  for (const pair of pairs) {
    const from = byId.get(pair.from);
    const to = byId.get(pair.to);
    if (from === undefined || to === undefined) {
      pairFindings.push({
        rule: "morph.contour-map",
        severity: "error",
        message: `${pair.from} -> ${pair.to}: unknown icon id`,
      });
      continue;
    }
    pairFindings.push(...validateMorphPair(pair, from, to));
  }
  return { reports, pairFindings };
}

/** Re-exported so callers can build overlays without importing geometry. */
export function sampledPoints(shape: ComposedShape): Float64Array[] {
  return shape.contours.map((spec) => resampleContour(spec.contour, { samples: SAMPLES }).points);
}

/** Parses a generated `d` back into a shape (used by the preview page). */
export function parseD(d: string): Shape {
  return parsePathData(d);
}
