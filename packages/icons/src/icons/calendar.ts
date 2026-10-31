/**
 * calendar — a rounded month box with two ring tabs on its top edge.
 *
 * The tabs are short vertical capsules that overlap the box's top stroke and
 * stop 0.5 units above the hole, so they never enter it; the frame's outer
 * stroke is what they merge into. Two tabs 8 units apart keep the top edge
 * legible at 16 px.
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const calendar: IconDefinition = {
  id: "calendar",
  family: "object",
  concept: "A rounded calendar page with two ring tabs rising above its top edge.",
  contours: mergeShapes(
    frame({ x: 4, y: 6, width: 16, height: 14, radius: 2, name: "page" }),
    pill([8, 3], [8, 5.5], { name: "left tab" }),
    pill([16, 3], [16, 5.5], { name: "right tab" }),
  ).contours,
};
