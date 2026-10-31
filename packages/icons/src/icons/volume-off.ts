/**
 * volume-off — the same speaker with a diagonal mute stroke.
 *
 * The waves are replaced by one capsule crossing the wave area; it starts 2
 * units clear of the speaker's rightmost point, so the mark still reads as
 * "speaker + slash" at 16 px. The speaker geometry is imported from `volume`,
 * not redrawn, so the morph between the two is a pure add/remove.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { volumeSpeaker } from "./volume";

export const volumeOff: IconDefinition = {
  id: "volume-off",
  family: "media",
  concept: "A solid speaker cone with a diagonal mute stroke across its sound side.",
  contours: mergeShapes(
    volumeSpeaker,
    pill([15, 5], [21, 19], { name: "slash", anchors: [[18, 12]] }),
  ).contours,
};
