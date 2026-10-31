/**
 * alert-triangle — a large triangle outline with a full exclamation mark.
 *
 * The triangle is three capsules: a base at y = 21 (outer edge 2..22) and two
 * long sides meeting at (12, 4). The stem sits higher than the pilot version and
 * is shortened to 2.5 units so the dot fits: its top cap clears the converging
 * sides, and both its 1.5-unit clearances (stem → dot, dot → base) are the one
 * intentional deviation from the 2-unit spacing rule. Clearing 2 units in both
 * places would leave no room for the dot, and an exclamation mark without its
 * dot reads as a plain vertical line at 16 px. The waiver below records that
 * trade; the global spacing rule is unchanged.
 */

import { disc, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const alertTriangle: IconDefinition = {
  id: "alert-triangle",
  family: "status",
  concept: "A rounded triangle outline enclosing a vertical exclamation stem and dot.",
  contours: mergeShapes(
    pill([3, 21], [21, 21], { name: "base" }),
    pill([3, 21], [12, 4], { name: "left side" }),
    pill([21, 21], [12, 4], { name: "right side" }),
    pill([12, 11.5], [12, 14], { name: "exclamation" }),
    disc({ centre: [12, 17.5], radius: 1, name: "dot" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The two long sides are drawn from the base corners up to the apex, so they start at the base rather than at their topmost point (ADR-014 D-04).",
    },
    {
      rule: "spacing.minimum",
      reason:
        "没有点的感叹号读成竖线 — an exclamation mark without its dot reads as a vertical line; the stem, dot and base are 1.5 units apart instead of 2 (owner decision, Wave 1 STOP-2).",
    },
  ],
};
