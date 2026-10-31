/**
 * eye-off 鈥?the eye with a diagonal stroke across it.
 *
 * There is no boolean subtraction in the engine (ADR-005), so the stroke is a
 * capsule drawn over the lid and pupil: a union, exactly like 鉁?s arms. The
 * slash runs corner to corner, which is what makes the middle frames of the
 * eye 鈫?eye-off morph read as a line growing rather than a shape splitting.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { eyeLids } from "./eye";
import { disc } from "../construct/index";

export const eyeOff: IconDefinition = {
  id: "eye-off",
  family: "action",
  concept: "The eye outline with a diagonal stroke drawn across it.",
  contours: mergeShapes(
    eyeLids,
    [disc({ centre: [12, 12], radius: 1.9, name: "pupil" })],
    [pill([5, 19], [19, 5], { name: "slash" })],
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "upper lid",
      reason:
        "The lid band is swept from the left corner to the right one, so it starts at that corner and its topmost point is on the arc (ADR-014 D-04).",
    },
    {
      rule: "start.canonical",
      contour: "slash",
      reason:
        "A 45-degree capsule has its topmost point at one end and its leftmost at the other, so no start point can be both; the construct starts at the cap tangent (ADR-014 D-04).",
    },
  ],
};
