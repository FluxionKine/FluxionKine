/**
 * unlock — the lock body with one end of the shackle lifted away.
 *
 * The shackle is a quarter turn from (8, 10.5) to (12, 6.5), so the shape has
 * the same contour count as `lock` and the morph only moves the arc's free end
 * (spec §5: same-kind pairs should stay isomorphic).
 */

import { arcBandThrough, frame, mergeShapes } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const unlock: IconDefinition = {
  id: "unlock",
  family: "action",
  concept: "A padlock whose shackle is open: one end lifted clear of the body.",
  contours: mergeShapes(
    frame({ x: 6, y: 10.5, width: 12, height: 7, radius: 2, name: "body" }),
    arcBandThrough({
      centre: [12, 10.5],
      radius: 4,
      from: [8, 10.5],
      to: [12, 6.5],
      name: "shackle",
    }),
  ).contours,
};
