/**
 * bell — a domed body, a lip bar and a clapper.
 *
 * The dome is a half ring whose round caps land inside the lip bar, and the
 * clapper is a disc whose top half sits inside the bar: both joins are unions,
 * not gaps, so nothing can drift apart at small sizes.
 */

import { arcBand, disc, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const bell: IconDefinition = {
  id: "bell",
  family: "social",
  concept: "A bell: a rounded dome over a wide lip bar with a small clapper below.",
  contours: mergeShapes(
    arcBand({ centre: [12, 13], radius: 5.5, startAngle: 180, endAngle: 360, name: "dome" }),
    pill([5, 14], [19, 14], { name: "lip" }),
    disc({ centre: [12, 16], radius: 1.6, name: "clapper" }),
  ).contours,
};
