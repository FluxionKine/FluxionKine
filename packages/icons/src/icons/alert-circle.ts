/**
 * alert-circle — the shared 8.5 ring with a vertical exclamation.
 *
 * The stem's clearances are exact: its cap is 2 from the ring's inner edge at
 * the top, and the dot is a further 2 below the stem. The dot is a disc rather
 * than a ring because at this size a hole would be thinner than the minimum
 * feature (ADR-014 §8 rule 11).
 */

import { disc, mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const alertCircle: IconDefinition = {
  id: "alert-circle",
  family: "status",
  concept: "A circular ring enclosing a dot below a short vertical stem.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    [disc({ centre: [12, 15.5], radius: 1, name: "dot" })],
    pill([12, 7.5], [12, 11.5], { name: "stem" }),
  ).contours,
};
