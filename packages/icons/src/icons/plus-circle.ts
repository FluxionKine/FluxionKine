/**
 * plus-circle — the shared 8.5 ring with a plus inside.
 *
 * Both bars end 2 units inside the ring's inner circle, and their caps meet at
 * the centre as a legal union (ADR-014 D-01). This completes the circular
 * badge family with minus-circle, which is the same ring and one bar.
 */

import { mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const plusCircle: IconDefinition = {
  id: "plus-circle",
  family: "status",
  concept: "A circular ring with a plus sign inside it.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    pill([7.5, 12], [16.5, 12], { name: "horizontal bar" }),
    pill([12, 7.5], [12, 16.5], { name: "vertical bar" }),
  ).contours,
};
