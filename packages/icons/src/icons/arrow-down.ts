/**
 * arrow-down — `arrow-right` rotated a quarter turn clockwise.
 *
 * The third transform of the pilot arrow; see arrow-up for why the start
 * points are inherited rather than rewritten.
 */

import { rotateShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { arrowRight } from "./arrow-right";

export const arrowDown: IconDefinition = {
  id: "arrow-down",
  family: "navigation",
  concept: "A vertical shaft ending in a V-shaped arrow head, pointing down.",
  contours: rotateShape(arrowRight, 90, [12, 12]).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The arrow is arrow-right rotated a quarter turn, so the shaft and barbs keep their inherited start points (ADR-014 D-04).",
    },
  ],
};
