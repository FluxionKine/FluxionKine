/**
 * stop — the stop square as a 2-unit stroke, not a filled block.
 *
 * The square is a `frame`: the centreline box is 6..18 with a 2-unit weight, so
 * the outer edge is 5..19 and the inner 7..17. The solid variant fills exactly
 * that outer rounded square; this outline is the light-on-dark shape the review
 * asked the media family to keep (review-checklist §6, answer 5).
 */

import { frame } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const stop: IconDefinition = {
  id: "stop",
  family: "media",
  concept: "A rounded square drawn as a 2-unit stroke: the stop mark.",
  contours: frame({ x: 6, y: 6, width: 12, height: 12, radius: 2, name: "square" }),
};
