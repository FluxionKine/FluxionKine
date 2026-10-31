/**
 * redo — `undo` mirrored across the vertical centre line.
 *
 * The same four strokes, turned to point right; `mirrorShape` reverses every
 * contour so the windings stay legal.
 */

import { mirrorShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { undoShape } from "./undo";

export const redo: IconDefinition = {
  id: "redo",
  family: "action",
  concept: "A right arrow whose shaft turns down through a quarter ring.",
  contours: mirrorShape(undoShape, "x", 12).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The mark is undo mirrored, so the barbs and the turn keep the start points they have in the original strokes (ADR-014 D-04).",
    },
  ],
};
