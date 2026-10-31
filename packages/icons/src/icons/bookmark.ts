/**
 * bookmark — a page marker: a rectangle with a V notch cut from the bottom,
 * drawn as a constant-width polygon ring.
 *
 * The ink is the band between the outer pentagon and its true inward offset
 * (`insetVertices`, 2 units), so the slanted V flanks stay 2 wide instead of
 * thinning the way a scaled-down copy would. The top corners are filleted by 1
 * (the canonical-start point lands within one unit of the top-left corner); the
 * two bottom points by 0.5 (they are ~50° sharp tips); the notch is reflex and
 * stays as drawn. The hole's convex corners are filleted by 1.5: an unfilleted
 * 50° tip measures 0.75 under `detail.minimum`, because the inward normal
 * crosses the tip too soon (the ink is actually thicker there, but the rule is
 * conservative for holes).
 */

import { insetVertices, polygon } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

/** Outer pentagon, clockwise; shared with `bookmark-solid`. */
export const BOOKMARK_OUTLINE: readonly Point[] = [
  [6, 3],
  [18, 3],
  [18, 21],
  [12, 16],
  [6, 21],
];

/** 1 on the top corners, 0.5 on the bottom tips, 0 at the reflex notch. */
export const BOOKMARK_FILLETS: readonly number[] = [1, 1, 0.5, 0, 0.5];

/** The band's inner edge: the same pentagon offset inward by one stroke weight. */
export const BOOKMARK_HOLE: readonly Point[] = insetVertices(BOOKMARK_OUTLINE, 2);

/**
 * The hole list rotated by one vertex so that `polygon`'s reversal for a hole
 * starts at the top-left corner — the canonical start — instead of the bottom.
 */
const HOLE_START = 1;
const HOLE_ORDER: readonly number[] = BOOKMARK_HOLE.map((_, index) => (index + HOLE_START) % 5);
const HOLE_POINTS: readonly Point[] = HOLE_ORDER.map((index) => BOOKMARK_HOLE[index] as Point);
const HOLE_FILLETS: readonly number[] = HOLE_ORDER.map((index) => (index === 3 ? 0 : 1.5));

export const bookmark: IconDefinition = {
  id: "bookmark",
  family: "object",
  concept: "A page marker: a rounded rectangle with a V notch cut from its bottom edge.",
  contours: [
    polygon({
      name: "bookmark outer",
      points: BOOKMARK_OUTLINE,
      radius: BOOKMARK_FILLETS,
      anchors: [
        BOOKMARK_OUTLINE[0] as Point,
        BOOKMARK_OUTLINE[1] as Point,
        BOOKMARK_OUTLINE[3] as Point,
      ],
    }),
    polygon({
      name: "bookmark hole",
      points: HOLE_POINTS,
      radius: HOLE_FILLETS,
      anchors: [BOOKMARK_OUTLINE[0] as Point],
      clockwise: false,
    }),
  ],
};
