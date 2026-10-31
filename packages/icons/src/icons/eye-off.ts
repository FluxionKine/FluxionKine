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
};
