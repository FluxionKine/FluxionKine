/**
 * undo — a left arrow whose shaft curls into a quarter ring.
 *
 * The head is two barbs sharing the tip at (7, 11); the shaft runs right and
 * its end cap merges into the quarter arc at (17, 11), which sweeps down to
 * (21, 16). That is the "turn back" gesture without a boolean subtraction: the
 * arc simply grows out of the shaft's end.
 */

import { arcBand, mergeShapes, pill } from "../construct/index";
import type { IconDefinition, ComposedShape } from "../construct/types";

export const undoShape: ComposedShape = mergeShapes(
  pill([7, 11], [10, 8], { name: "upper barb" }),
  pill([7, 11], [10, 14], { name: "lower barb" }),
  pill([8, 11], [17, 11], { name: "shaft" }),
  arcBand({ centre: [17, 16], radius: 4, startAngle: 270, endAngle: 360, name: "turn" }),
);

export const undo: IconDefinition = {
  id: "undo",
  family: "action",
  concept: "A left arrow whose shaft turns down through a quarter ring.",
  contours: undoShape.contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "upper barb",
      reason:
        "The upper barb is drawn from the shared arrow tip outward, so it starts at the joint rather than at its own topmost point (ADR-014 D-04).",
    },
  ],
};
