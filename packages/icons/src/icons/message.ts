/**
 * message — a rounded speech bubble with a tail.
 *
 * The tail is a capsule attached to the bubble's bottom stroke, so the union
 * has no seam; it stops above the hole, and the hole-to-tail spacing is exempt
 * because the tail merges into the parent stroke (ADR-014 §8 rule 10).
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const message: IconDefinition = {
  id: "message",
  family: "object",
  concept: "A rounded speech bubble with a short tail at its bottom-left corner.",
  contours: mergeShapes(
    frame({ x: 3, y: 4, width: 18, height: 14, radius: 2, name: "bubble" }),
    pill([7, 19], [5.5, 21], { name: "tail" }),
  ).contours,
};
