/**
 * file — a page with a clipped top-right corner, drawn as a polygon ring.
 *
 * The outer pentagon's clipped corner is the fold cue; the hole is the true
 * inward offset (`insetVertices`, 2 units), so the band stays even on the
 * diagonal. The hole list is rotated so its reversed start lands on the
 * top-left corner, the canonical start (ADR-014 D-04).
 */

import { insetVertices, polygon } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

/** Outer page, clockwise; the top-right corner is cut by a 45° edge. */
export const FILE_OUTLINE: readonly Point[] = [
  [6, 3],
  [15, 3],
  [20, 8],
  [20, 21],
  [6, 21],
];

const FILE_FILLETS: readonly number[] = [1, 1, 1, 1, 1];
const HOLE = insetVertices(FILE_OUTLINE, 2);
const HOLE_ORDER = HOLE.map((_, index) => (index + 1) % HOLE.length);
const HOLE_POINTS = HOLE_ORDER.map((index) => HOLE[index] as Point);

export const file: IconDefinition = {
  id: "file",
  family: "object",
  concept: "A document outline whose top-right corner is clipped as a fold.",
  contours: [
    polygon({
      name: "page",
      points: FILE_OUTLINE,
      radius: FILE_FILLETS,
      anchors: [FILE_OUTLINE[0] as Point, FILE_OUTLINE[1] as Point, FILE_OUTLINE[4] as Point],
    }),
    polygon({
      name: "page hole",
      points: HOLE_POINTS,
      anchors: [FILE_OUTLINE[0] as Point],
      clockwise: false,
    }),
  ],
};
