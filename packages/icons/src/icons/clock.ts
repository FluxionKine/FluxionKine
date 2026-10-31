/**
 * clock — the shared 8.5 ring with two hands.
 *
 * Each hand is drawn from its outer end so its start is the canonical topmost
 * point (ADR-014 D-04); both caps meet at the centre, so the union has no
 * seam. The hands stop 2 units inside the ring's inner circle.
 */

import { mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const clock: IconDefinition = {
  id: "clock",
  family: "object",
  concept: "A circular ring with an hour hand up and a minute hand to the right.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    pill([12, 7.5], [12, 12], { name: "hour hand" }),
    pill([12, 12], [16, 12], { name: "minute hand" }),
  ).contours,
};
