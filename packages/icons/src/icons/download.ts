/**
 * download — a shaft, a V head and a base tray.
 *
 * The head's vertex lands on the shaft's end cap at (12, 15); the tray is a
 * separate bar three units below, which is exactly what the morph to a future
 * "save" mark needs.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const download: IconDefinition = {
  id: "download",
  family: "action",
  concept: "A downward arrow with a shallow V head above a base tray.",
  contours: mergeShapes(
    pill([12, 4], [12, 15], { name: "shaft" }),
    pill([7, 10], [12, 15], { name: "left barb" }),
    pill([12, 15], [17, 10], { name: "right barb" }),
    pill([6, 20], [18, 20], { name: "tray" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "right barb",
      reason:
        "The right barb is drawn from the vertex where it meets the shaft's end cap, like the other joined strokes of this set (ADR-014 D-04).",
    },
  ],
};
