/**
 * Shape model and whole-path parsing (M2-04).
 *
 * `parsePathData` is the only entry point the rest of the engine needs for
 * path data: lex -> normalize -> `Shape`. It takes path data and nothing else,
 * because geometry receives geometry only.
 *
 * What does *not* enter a `Shape`:
 *
 * - presentation attributes (`fill`, `stroke`, `class`, `opacity`, …);
 * - `transform`: a shape carrying a transform must be transformed by the
 *   caller *before* it reaches geometry (the corpus tooling does this and marks
 *   the result). Geometry has no matrix type in v0.1;
 * - document structure: a `<path>` inside a `<g>` is the document tooling's
 *   problem, not this package's (ADR-004).
 */

import { normalizePathData } from "./path/normalize";
import type { Contour, Shape } from "./types";

/**
 * Parses SVG path data into normalized contours.
 *
 * Throws `UnsupportedPathCommandError` for `A`/`a` and `PathSyntaxError` for
 * malformed path data; degenerate sub-paths are kept and flagged.
 */
export function parsePathData(d: string): Shape {
  return { contours: normalizePathData(d) };
}

/** Wraps already-built contours (e.g. from the primitives) into a `Shape`. */
export function shapeFromContours(contours: readonly Contour[]): Shape {
  return { contours: [...contours] };
}
