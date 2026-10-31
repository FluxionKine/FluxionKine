/**
 * skip-forward — a solid triangle before a vertical bar.
 *
 * The triangle is the play mark's construction, moved left and shortened; the
 * bar sits exactly 2 units from its tip, so the pair never fuses at 16 px. The
 * bar is a capsule like every other stroke in the set.
 */

import { mergeShapes, pill, polygon } from "../construct/index";
import type { IconDefinition, ComposedShape } from "../construct/types";

const TRIANGLE = [
  [6, 6.5],
  [15, 12],
  [6, 17.5],
] as const;

export const skipForwardShape: ComposedShape = mergeShapes(
  polygon({ name: "triangle", points: TRIANGLE, radius: 2, solid: true }),
  pill([18, 6], [18, 18], { name: "bar" }),
);

export const skipForward: IconDefinition = {
  id: "skip-forward",
  family: "media",
  concept: "A solid triangle pointing right, followed by a vertical bar.",
  contours: skipForwardShape.contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "triangle",
      reason:
        "The solid triangle starts at its first polygon vertex after the fillet, which is the primitive's contract for every polygon (ADR-014 D-04).",
    },
  ],
};
