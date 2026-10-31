/**
 * alert-triangle — a large triangle outline with an exclamation bar inside.
 *
 * The triangle is three capsules: a base at y = 21 (outer edge 2..22) and two
 * long sides meeting at (12, 4). Inside a 2-unit stroke, the 2-unit clearances
 * leave room for a bar but **not** for a separate dot: the dot would need
 * 2 units above the base and 2 below the stem, which is more vertical space
 * than the clear interior has once the sides converge. The bar alone is the
 * honest exclamation; the review packet records the deviation.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const alertTriangle: IconDefinition = {
  id: "alert-triangle",
  family: "status",
  concept: "A rounded triangle outline with a single vertical exclamation bar inside.",
  contours: mergeShapes(
    pill([3, 21], [21, 21], { name: "base" }),
    pill([3, 21], [12, 4], { name: "left side" }),
    pill([21, 21], [12, 4], { name: "right side" }),
    pill([12, 14], [12, 17], { name: "exclamation" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The two long sides are drawn from the base corners up to the apex, so they start at the base rather than at their topmost point (ADR-014 D-04).",
    },
  ],
};
