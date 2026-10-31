/**
 * trash — a lid bar with a handle above it, over a body.
 *
 * The handle sits high enough to show two units above the lid (it used to be
 * swallowed by it, which turned the icon into "a box with a thick lid"), and its
 * caps still land inside the lid so the join is a union rather than a gap.
 */

import { arcBand, frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const trash: IconDefinition = {
  id: "trash",
  family: "action",
  concept: "A bin: a handle above a wide lid bar, over a hollow rectangular body.",
  contours: mergeShapes(
    arcBand({ centre: [12, 6.5], radius: 2.5, startAngle: 180, endAngle: 360, name: "handle" }),
    pill([4, 7], [20, 7], { name: "lid" }),
    frame({ x: 6.5, y: 8.5, width: 11, height: 10.5, radius: 2, name: "body" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "handle",
      reason:
        "The handle is an arc band swept from 180 degrees, so it starts at its left end rather than at the top of the arch (ADR-014 D-04).",
    },
  ],
};
