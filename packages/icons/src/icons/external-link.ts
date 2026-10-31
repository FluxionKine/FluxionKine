/**
 * external-link — a rounded box with an arrow leaving its top-right corner.
 *
 * The arrow is the hard part in a stroked set: a stroke that crosses the box's
 * stroke would also cross its hole, which ADR-014 D-01 forbids. So the shaft
 * starts just outside the **outer** corner arc — far enough out to clear the
 * hole (3.82 units from the corner centre, more than 1 + 1) but close enough for
 * its round cap to merge into the outer stroke — and runs outward at 45°, where
 * the V head sits. The head's barbs are horizontal and vertical so the arrow
 * keeps the set's right-angle vocabulary.
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const CORNER: Point = [15, 9];

export const externalLink: IconDefinition = {
  id: "external-link",
  family: "navigation",
  concept: "A rounded box with a 45° arrow leaving its top-right corner, the shaft merging into the corner stroke.",
  contours: mergeShapes(
    frame({ x: 4, y: 9, width: 11, height: 10, radius: 2, name: "box" }),
    pill([15.75, 8.25], [21, 3], {
      name: "shaft",
      anchors: [CORNER, [21, 3]],
    }),
    pill([21, 3], [16, 3], { name: "upper barb" }),
    pill([21, 3], [21, 8], { name: "lower barb" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The 45° shaft and the horizontal barb are drawn outward from the box corner and the arrow head, so they start mid-mark rather than at their topmost point (ADR-014 D-04).",
    },
  ],
};
