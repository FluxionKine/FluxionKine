/**
 * eye 鈥?two lid bands meeting at the corners, plus a pupil.
 *
 * Each lid is an arc band of radius 10 whose centreline runs exactly through its
 * two corner points, so `arcBandThrough` derives the angles and the caps land on
 * (4, 12) and (20, 12) to the last bit. The pupil is a disc: at this size a ring
 * would have a hole thinner than the minimum feature.
 *
 * `eyeOff` reuses this contour list, so the two icons cannot drift apart.
 */

import { arcBandThrough, disc, mergeShapes } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition, ComposedShape } from "../construct/types";

const LEFT: Point = [4, 12];
const RIGHT: Point = [20, 12];
const LID_RADIUS = 10;

/** The almond, without the pupil, for `eye-off` to reuse. */
export const eyeLids: ComposedShape = mergeShapes(
  arcBandThrough({ centre: [12, 18], radius: LID_RADIUS, from: LEFT, to: RIGHT, name: "upper lid" }),
  arcBandThrough({ centre: [12, 6], radius: LID_RADIUS, from: RIGHT, to: LEFT, name: "lower lid" }),
);

export const eye: IconDefinition = {
  id: "eye",
  family: "action",
  concept: "An almond-shaped lid outline around a round pupil.",
  contours: mergeShapes(eyeLids, [disc({ centre: [12, 12], radius: 1.9, name: "pupil" })]).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "upper lid",
      reason:
        "The lid band is swept from the left corner to the right one, so it starts at that corner and its topmost point is on the arc (ADR-014 D-04).",
    },
    {
      rule: "spacing.minimum",
      contour: "pupil",
      reason:
        "A 2-unit stroke leaves 1.1 units between the pupil and each lid in the almond's 6-unit opening; clearing 2 units would shrink the pupil below legibility at 16 px (ADR-014, pilot decision 3).",
    },
  ],
};
