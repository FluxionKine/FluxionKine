/**
 * mail — a rounded envelope with a V fold inside.
 *
 * The fold is two capsules whose caps land 2 units inside the frame's hole on
 * every side; it is deliberately a closed fold inside the box rather than an
 * open flap, because a stroke that crosses the frame would also cross its hole
 * (ADR-014 D-01).
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const mail: IconDefinition = {
  id: "mail",
  family: "object",
  concept: "A rounded envelope with a V-shaped fold drawn inside it.",
  contours: mergeShapes(
    frame({ x: 3, y: 7, width: 18, height: 11, radius: 2, name: "envelope" }),
    pill([7, 11], [12, 14], { name: "left fold" }),
    pill([12, 14], [17, 11], { name: "right fold" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "right fold",
      reason:
        "The right fold is drawn from the joint at the V's vertex, so it starts mid-mark rather than at its own topmost point (ADR-014 D-04).",
    },
  ],
};
