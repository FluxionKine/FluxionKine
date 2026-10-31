/**
 * pause — two vertical capsules.
 *
 * Four units of clear space between the bars, so the pair never reads as one
 * block at 16 px.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const pause: IconDefinition = {
  id: "pause",
  family: "media",
  concept: "Two vertical bars of equal height with fully rounded ends.",
  solidSameAsOutline: true,
  contours: mergeShapes(
    pill([9, 6], [9, 18], { name: "left bar" }),
    pill([15, 6], [15, 18], { name: "right bar" }),
  ).contours,
};
