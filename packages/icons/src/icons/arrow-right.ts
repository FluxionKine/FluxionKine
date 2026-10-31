/**
 * arrow-right — a shaft, plus a V head anchored at the shaft's tip.
 *
 * The head's vertex sits exactly on the shaft's end cap at (19, 12), so the
 * union has no seam. Spans x 3..20, y 5.3..18.7.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const arrowRight: IconDefinition = {
  id: "arrow-right",
  family: "navigation",
  concept: "A horizontal shaft ending in a V-shaped arrow head.",
  contours: mergeShapes(
    pill([4, 12], [19, 12], { name: "shaft" }),
    pill([13, 6], [19, 12], { name: "upper barb" }),
    pill([19, 12], [13, 18], { name: "lower barb" }),
  ).contours,
};
