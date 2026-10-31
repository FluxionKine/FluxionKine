/**
 * skip-back — `skip-forward` mirrored across the vertical centre line.
 *
 * One construction, two directions; the mirror keeps the mesh identical, and
 * the start points stay where the original strokes began (now mirrored).
 */

import { mirrorShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { skipForwardShape } from "./skip-forward";

export const skipBack: IconDefinition = {
  id: "skip-back",
  family: "media",
  concept: "A vertical bar followed by a solid triangle pointing left.",
  contours: mirrorShape(skipForwardShape, "x", 12).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The mark is skip-forward mirrored, so the triangle and bar keep their inherited start points (ADR-014 D-04).",
    },
  ],
};
