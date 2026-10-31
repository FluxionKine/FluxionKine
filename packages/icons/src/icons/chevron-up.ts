/**
 * chevron-up — `chevron-down` mirrored across the horizontal centre line.
 *
 * A mirror reverses winding, so `mirrorShape` also reverses every contour back
 * to clockwise; the arms keep their names and their start points (ADR-014 D-04).
 * Same geometry as the downward chevron, so the two cannot drift apart.
 */

import { mirrorShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { chevronDownShape } from "./chevron-down";

export const chevronUp: IconDefinition = {
  id: "chevron-up",
  family: "navigation",
  concept: "An upward V: the downward chevron mirrored across the horizontal centre line.",
  contours: mirrorShape(chevronDownShape, "y", 12).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "A mirror keeps each arm's start point, so the arms begin at their old caps instead of at the new topmost point (ADR-014 D-04).",
    },
  ],
};
