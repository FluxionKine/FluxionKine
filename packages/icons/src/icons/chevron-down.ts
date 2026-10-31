/**
 * chevron-down — a V of two capsules meeting at the bottom point.
 *
 * The arms are at ±45°, spanning x 4..20 and y 7.5..16.5. `chevron-right` is
 * this shape rotated, so the two cannot drift apart.
 */

import { mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import type { ComposedShape } from "../construct/types";

/** The V, kept separate so `chevron-right` can rotate exactly this geometry. */
export const chevronDownShape: ComposedShape = mergeShapes(
  pill([5, 8.5], [12, 15.5], { name: "left arm" }),
  pill([12, 15.5], [19, 8.5], { name: "right arm" }),
);

export const chevronDown: IconDefinition = {
  id: "chevron-down",
  family: "navigation",
  concept: "A downward V made of two rounded arms meeting at the bottom point.",
  contours: chevronDownShape.contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "right arm",
      reason:
        "The right arm is drawn from the vertex where the two arms meet, so it starts mid-mark instead of at its own topmost point (ADR-014 D-04).",
    },
  ],
};
