/**
 * arrow-up — `arrow-right` rotated a quarter turn counter-clockwise.
 *
 * As with arrow-left, the geometry is the pilot arrow's, transformed into
 * place; the start points inherit the rotation.
 */

import { rotateShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { arrowRight } from "./arrow-right";

export const arrowUp: IconDefinition = {
  id: "arrow-up",
  family: "navigation",
  concept: "A vertical shaft ending in a V-shaped arrow head, pointing up.",
  contours: rotateShape(arrowRight, -90, [12, 12]).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The arrow is arrow-right rotated a quarter turn, so the shaft and barbs keep their inherited start points (ADR-014 D-04).",
    },
  ],
};
