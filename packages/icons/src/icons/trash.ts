/**
 * trash — a lid bar with a handle, over a tapered body.
 *
 * The handle is a half ring sitting on the lid, the lid is one wide bar, and the
 * body is a 11 x 10.5 centreline frame whose top edge runs through the lid. All
 * three joins are unions.
 */

import { arcBand, frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const trash: IconDefinition = {
  id: "trash",
  family: "action",
  concept: "A bin: a handle above a wide lid bar, over a hollow rectangular body.",
  contours: mergeShapes(
    arcBand({ centre: [12, 8], radius: 2.5, startAngle: 180, endAngle: 360, name: "handle" }),
    pill([4, 7], [20, 7], { name: "lid" }),
    frame({ x: 6.5, y: 8.5, width: 11, height: 10.5, radius: 2, name: "body" }),
  ).contours,
};
