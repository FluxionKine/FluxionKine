/**
 * chevron-left — `chevron-down` rotated a quarter turn clockwise.
 *
 * Positive rotation is clockwise on screen, so the downward V turns to point
 * left. 90° rotations are exact (ADR-014 §7), so the anchors stay on the grid.
 */

import { rotateShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { chevronDownShape } from "./chevron-down";

export const chevronLeft: IconDefinition = {
  id: "chevron-left",
  family: "navigation",
  concept: "A leftward chevron: the downward V rotated a quarter turn.",
  contours: rotateShape(chevronDownShape, 90, [12, 12]).contours,
};
