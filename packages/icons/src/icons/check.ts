/**
 * check — a short down-right stroke joined to a long up-right stroke.
 *
 * The two capsules share the joint at (9, 17), so their round caps coincide and
 * the corner reads as one rounded turn. Spans x 4..20, y 6..18.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const check: IconDefinition = {
  id: "check",
  family: "action",
  concept: "A short stroke descending to the right and a longer one rising from it.",
  contours: mergeShapes(
    pill([5, 13], [9, 17], { name: "short stroke" }),
    pill([9, 17], [19, 7], { name: "long stroke" }),
  ).contours,
};
