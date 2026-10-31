/**
 * search — a ring lens with a diagonal handle into its lower right.
 *
 * The lens is a 4.5-unit-centreline ring centred at (10, 10): outer radius 5.5,
 * hole 3.5. The handle starts inside the ring's stroke, so the union has no
 * seam, and ends with a cap that reaches (19.7, 19.7).
 */

import { mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const search: IconDefinition = {
  id: "search",
  family: "navigation",
  concept: "A circular lens with a short diagonal handle running down to the right.",
  contours: mergeShapes(
    ring({ centre: [10, 10], radius: 4.5, name: "lens" }),
    pill([13.5, 13.5], [19, 19], { name: "handle" }),
  ).contours,
};
