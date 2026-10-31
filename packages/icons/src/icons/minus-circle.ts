/**
 * minus-circle — the shared 8.5 ring with a single bar inside.
 *
 * The bar ends 2 units inside the ring's inner circle; it is the same bar as
 * plus-circle's horizontal arm, so the two morph cleanly (ADR-014 A4).
 */

import { mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const minusCircle: IconDefinition = {
  id: "minus-circle",
  family: "status",
  concept: "A circular ring with a single horizontal bar inside it.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    pill([7.5, 12], [16.5, 12], { name: "bar" }),
  ).contours,
};
