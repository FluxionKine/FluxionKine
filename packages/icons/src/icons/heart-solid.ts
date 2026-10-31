/**
 * heart-solid — the same heart, filled.
 *
 * Same anchors and per-vertex fillets as `heart`, with two deliberate changes
 * that keep it inside the solid rules:
 *
 * - the lobes use 2.5 instead of 2.6, the solid polygon cap (`corner.radius-range`);
 * - the vertex list is rotated so the filled contour starts at the left lobe,
 *   which is the topmost-leftmost point once the lobes are cut by 2.5
 *   (the outline's 2.6 puts the topmost point on the right lobe instead).
 *
 * No inner contour: the mark is one silhouette (ADR-014 §6 variant model).
 */

import { polygon } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { HEART_CENTRE, HEART_FILLETS, HEART_OUTLINE } from "./heart";

/** Left lobe first in the drawn order, so the reversed solid starts there. */
const ROTATION = 2;
const SOLID_POINTS = [
  ...HEART_OUTLINE.slice(ROTATION),
  ...HEART_OUTLINE.slice(0, ROTATION),
];
const SOLID_FILLETS = [
  ...HEART_FILLETS.slice(ROTATION),
  ...HEART_FILLETS.slice(0, ROTATION),
].map((radius) => (radius > 2.5 ? 2.5 : radius));

export const heartSolid: IconDefinition = {
  id: "heart-solid",
  baseId: "heart",
  variant: "solid",
  family: "social",
  concept: "A filled heart: the outline's anchor list with no hole, so the lobes read at small sizes.",
  contours: [
    polygon({
      name: "heart",
      points: SOLID_POINTS,
      radius: SOLID_FILLETS,
      anchors: [HEART_CENTRE],
      solid: true,
    }),
  ],
};
