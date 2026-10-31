/**
 * star-solid — the same five-point star, filled.
 *
 * Same anchors and outer fillets as `star`; the hole is dropped, so the "saved"
 * state is one silhouette. The solid fillet cap is 2.5, and the tips stay at 0.7
 * so the points keep reading as points at 16 px (ADR-014 §6 variant model).
 */

import { polygon } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { STAR_CENTRE, STAR_OUTER_FILLETS, starSilhouette } from "./star";

export const starSolid: IconDefinition = {
  id: "star-solid",
  baseId: "star",
  variant: "solid",
  family: "social",
  concept: "A filled five-point star: the outline's anchors with no inner star.",
  contours: [
    polygon({
      name: "star",
      points: starSilhouette(),
      radius: STAR_OUTER_FILLETS,
      anchors: [STAR_CENTRE],
      solid: true,
    }),
  ],
};
