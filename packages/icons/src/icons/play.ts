/**
 * play — a solid triangle pointing right, all three corners rounded.
 *
 * Equilateral in proportion (base 15, height 13) with a 2.5 fillet, so the mark
 * keeps the set's rounded language without becoming a lozenge at 16 px.
 */

import { polygon } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const play: IconDefinition = {
  id: "play",
  family: "media",
  concept: "A solid triangle pointing right with all three corners rounded.",
  solidSameAsOutline: true,
  contours: [
    polygon({
      name: "triangle",
      points: [
        [7, 4.5],
        [20, 12],
        [7, 19.5],
      ],
      radius: 2.5,
      solid: true,
    }),
  ],
  waivers: [
    {
      rule: "start.canonical",
      contour: "triangle",
      reason:
        "The rounded triangle starts at its first polygon vertex after the fillet, which is the primitive's contract for every polygon (ADR-014 D-04).",
    },
  ],
};
