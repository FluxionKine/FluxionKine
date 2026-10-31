/**
 * filter — a top bar over a V of two rounded arms.
 *
 * The arms' end caps land inside the bar, so the three strokes are one union
 * with no seam; the V's vertex is a single shared cap. Bar 16 + arms 11 each
 * keeps the mark inside the 2..22 safe area.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const filter: IconDefinition = {
  id: "filter",
  family: "action",
  concept: "A funnel: a full-width bar above two arms converging to a point.",
  contours: mergeShapes(
    pill([4, 6], [20, 6], { name: "top bar" }),
    pill([5.5, 7], [12, 16], { name: "left arm" }),
    pill([18.5, 7], [12, 16], { name: "right arm" }),
  ).contours,
};
