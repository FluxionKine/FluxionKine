/**
 * copy — a front sheet with the back sheet's two edges showing.
 *
 * The back sheet is an L of two capsules, not a second frame: two overlapping
 * frames would put one frame's hole across the other frame's band, which
 * ADR-014 D-01 forbids. The L is offset by 2 from the front box on both axes,
 * exactly the minimum spacing, so the two sheets read apart at 16 px.
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const copy: IconDefinition = {
  id: "copy",
  family: "action",
  concept: "A front document with the top and right edges of a second sheet behind it.",
  contours: mergeShapes(
    frame({ x: 4, y: 9, width: 10, height: 11, radius: 2, name: "front" }),
    pill([8, 5], [19, 5], { name: "back top" }),
    pill([19, 5], [19, 16], { name: "back side" }),
  ).contours,
};
