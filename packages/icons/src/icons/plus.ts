/**
 * plus — one horizontal and one vertical capsule crossing at the centre.
 *
 * Both arms are 16 units between cap centres at (12, 12), so the mark spans
 * 3..21 on both axes. The arms overlap; ADR-014 D-01 makes that a legal union.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const plus: IconDefinition = {
  id: "plus",
  family: "action",
  concept: "A horizontal and a vertical bar of equal length crossing at the centre.",
  contours: mergeShapes(
    pill([4, 12], [20, 12], { name: "horizontal bar" }),
    pill([12, 4], [12, 20], { name: "vertical bar" }),
  ).contours,
};
