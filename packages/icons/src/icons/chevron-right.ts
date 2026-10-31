/**
 * chevron-right — `chevron-down` rotated a quarter turn about the centre.
 *
 * Kept as a transform of the same contour list rather than a second set of
 * numbers: spec §5.6 asks a family to share one construction, and a 90° rotation
 * is exact (ADR-014 §7), so the anchors stay on the half-unit grid.
 */

import { rotateShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { chevronDownShape } from "./chevron-down";

export const chevronRight: IconDefinition = {
  id: "chevron-right",
  family: "navigation",
  concept: "A rightward chevron: the downward V rotated a quarter turn about the centre.",
  contours: rotateShape(chevronDownShape, -90, [12, 12]).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "left arm",
      reason:
        "This chevron is chevron-down rotated a quarter turn, so each arm keeps the start point it has in the downward shape (ADR-014 D-04).",
    },
    {
      rule: "start.canonical",
      contour: "right arm",
      reason:
        "This chevron is chevron-down rotated a quarter turn, so each arm keeps the start point it has in the downward shape (ADR-014 D-04).",
    },
  ],
};
