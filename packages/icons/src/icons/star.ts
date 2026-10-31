/**
 * star — a five-point outline with a matching counter-clockwise hole.
 *
 * Both contours share the same construction (tips on a 9.5 / 6.4 radius, valleys
 * on 4.6 / 2.8), so the stroke stays even around the arms instead of thinning at
 * the points. Tips are filleted; the valleys are reflex and stay sharp.
 *
 * The hole's tips carry a larger fillet than the outer's on purpose: a pointed
 * outer tip is a deliberate silhouette, while a pointed hole tip would hold the
 * inner width below the 2-unit minimum.
 */

import { polygon, starPoints } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const CENTRE: Point = [12, 12];

export const STAR_CENTRE: Point = CENTRE;

/** Fillets alternate tip / valley; valleys are reflex, so 0 means "as drawn". */
export const STAR_OUTER_FILLETS: readonly number[] = [0.7, 0, 0.7, 0, 0.7, 0, 0.7, 0, 0.7, 0];
export const STAR_INNER_FILLETS: readonly number[] = [1.3, 0, 1.3, 0, 1.3, 0, 1.3, 0, 1.3, 0];

/** The five-point silhouette, shared with `star-solid`. */
export function starSilhouette(): ReturnType<typeof starPoints> {
  return starPoints({ centre: CENTRE, outerRadius: 9.5, innerRadius: 4.6 });
}

export const star: IconDefinition = {
  id: "star",
  family: "social",
  concept: "A five-point star outline with a smaller star punched out of it.",
  contours: [
    polygon({
      name: "star outer",
      points: starSilhouette(),
      radius: STAR_OUTER_FILLETS,
      anchors: [CENTRE],
    }),
    polygon({
      name: "star hole",
      points: starPoints({ centre: CENTRE, outerRadius: 6.4, innerRadius: 2.8 }),
      radius: STAR_INNER_FILLETS,
      clockwise: false,
      anchors: [CENTRE],
    }),
  ],
  waivers: [
    {
      rule: "start.canonical",
      contour: "star hole",
      reason:
        "The hole is the same ten-vertex star construction drawn clockwise, so it starts on that vertex rather than at the topmost point (ADR-014 D-04).",
    },
  ],
};
