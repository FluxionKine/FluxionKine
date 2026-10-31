/**
 * The canonical writer (ADR-014 D-02, D-03).
 *
 * Emits `M`, `L`, `C`, `Z` only, all absolute, at the source-file precision
 * tier of ADR-010 (2 decimals, via `formatNumber` from `@fluxionkine/morph` —
 * the one formatter, not a second implementation).
 *
 * Byte layout, deliberately fixed:
 *
 * - tokens separated by one space (`M4 5 L20 5 C…`);
 * - sub-paths separated by a newline plus four spaces, so each contour starts
 *   on its own line under `<path … d="` (spec §3.4 asks for exactly that, and
 *   it is what the committed `menu.svg` / `close.svg` already look like);
 * - nothing else — no `H`/`V`, no shorthand, no commas.
 *
 * The migration test asserts these two files regenerate byte for byte, so this
 * format is a contract, not a preference.
 */

import type { Contour, Point, Segment } from "@fluxionkine/geometry";
import { formatNumber } from "@fluxionkine/morph";

import type { ComposedShape, IconDefinition } from "./construct/types";

/** ADR-010's source-file tier. */
export const SOURCE_PRECISION: number = 2;

/** Separator between sub-paths: newline plus the `<path>` continuation indent. */
export const SUBPATH_SEPARATOR: string = "\n    ";

/** Root element shared by every icon (spec §3.1). */
export const SVG_HEADER: string = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">';

function pair(p: Point): string {
  return `${formatNumber(p[0], SOURCE_PRECISION)} ${formatNumber(p[1], SOURCE_PRECISION)}`;
}

function segmentText(segment: Segment): string {
  if (segment.type === "M" || segment.type === "L") {
    return `${segment.type}${pair(segment.to)}`;
  }
  if (segment.type === "C") {
    return `C${pair(segment.c1)} ${pair(segment.c2)} ${pair(segment.to)}`;
  }
  return "Z";
}

/** Path data for one contour, `M … Z`. */
export function pathDataOfContour(contour: Contour): string {
  return contour.segments.map(segmentText).join(" ");
}

/** Path data for a whole shape: contours joined by `SUBPATH_SEPARATOR`. */
export function pathDataOf(shape: ComposedShape): string {
  return shape.contours.map((spec) => pathDataOfContour(spec.contour)).join(SUBPATH_SEPARATOR);
}

/** The complete `.svg` file for one icon, trailing newline included. */
export function svgOf(icon: IconDefinition): string {
  return `${SVG_HEADER}\n  <title>${icon.id}</title>\n  <path fill="currentColor" d="${pathDataOf(icon)}"/>\n</svg>\n`;
}

/** A geometry `Shape` for the planner and the matcher. */
export function geometryShapeOf(shape: ComposedShape): { contours: Contour[] } {
  return { contours: shape.contours.map((spec) => spec.contour) };
}
