/**
 * sort — two arrows, one up and one down, on the centre line.
 *
 * The same shaft-and-barb construction in both directions: four barbs join two
 * shafts, and the 4-unit gap between the shafts keeps the pair readable at
 * 16 px. The heads are drawn from their joint, so the barbs inherit the starts
 * of the joint rather than their own apexes.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const sort: IconDefinition = {
  id: "sort",
  family: "action",
  concept: "An upward arrow above a downward arrow: the sort direction pair.",
  contours: mergeShapes(
    pill([12, 4], [12, 9], { name: "up shaft" }),
    pill([9, 7], [12, 4], { name: "up left barb" }),
    pill([15, 7], [12, 4], { name: "up right barb" }),
    pill([12, 20], [12, 15], { name: "down shaft" }),
    pill([9, 17], [12, 20], { name: "down left barb" }),
    pill([15, 17], [12, 20], { name: "down right barb" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The arrow heads are drawn from their joints (the shaft ends), so the four barbs and the descending shaft inherit non-canonical starts (ADR-014 D-04).",
    },
  ],
};
