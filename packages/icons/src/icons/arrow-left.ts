/**
 * arrow-left — `arrow-right` rotated 180° about the canvas centre.
 *
 * Same shaft, barb and tip geometry as the pilot arrow; only the direction
 * changes, and it is generated (not re-typed) so the four arrows stay one
 * family. A half turn puts every start point at the opposite end, hence the
 * start-point waiver.
 */

import { rotateShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { arrowRight } from "./arrow-right";

export const arrowLeft: IconDefinition = {
  id: "arrow-left",
  family: "navigation",
  concept: "A horizontal shaft ending in a V-shaped arrow head, pointing left.",
  contours: rotateShape(arrowRight, 180, [12, 12]).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "A half turn moves every stroke's start point to the opposite end, so the starts are inherited from arrow-right rather than canonical (ADR-014 D-04).",
    },
  ],
};
