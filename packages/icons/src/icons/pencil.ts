/**
 * pencil — a diagonal barrel with a solid point and a ferrule band.
 *
 * Three pieces, all derived from two 45° points (10.5, 13.5) and (18.5, 5.5):
 * the barrel is a capsule between them, the point is a filled triangle whose
 * base passes through the lower cap, and the ferrule is a short perpendicular
 * capsule at the upper cap. The triangle is solid by design — a stroked point
 * would collapse at 16 px — and is marked solid so `corner.radius-range`
 * applies the 2.5 cap.
 */

import { polygon, mergeShapes, pill } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const TAIL: Point = [18.5, 5.5];
const HEAD: Point = [10.5, 13.5];
const NORMAL: Point = [Math.SQRT1_2, Math.SQRT1_2];
const BACK: Point = [-Math.SQRT1_2, Math.SQRT1_2];

const point: Point[] = [
  [HEAD[0] + BACK[0] * 4, HEAD[1] + BACK[1] * 4],
  [HEAD[0] + NORMAL[0] * 1.4, HEAD[1] + NORMAL[1] * 1.4],
  [HEAD[0] - NORMAL[0] * 1.4, HEAD[1] - NORMAL[1] * 1.4],
];

export const pencil: IconDefinition = {
  id: "pencil",
  family: "action",
  concept: "A diagonal pencil: a capsule barrel, a solid point and a perpendicular ferrule.",
  contours: mergeShapes(
    pill(HEAD, TAIL, { name: "barrel", anchors: [HEAD, TAIL] }),
    pill(
      [TAIL[0] - NORMAL[0] * 1.5, TAIL[1] - NORMAL[1] * 1.5],
      [TAIL[0] + NORMAL[0] * 1.5, TAIL[1] + NORMAL[1] * 1.5],
      { name: "ferrule", anchors: [TAIL] },
    ),
    polygon({
      name: "point",
      points: point,
      radius: 0.4,
      anchors: [HEAD],
      solid: true,
    }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The 45-degree barrel and the solid point start at cap tangents derived from the HEAD/TAIL design keys, not at their topmost points (ADR-014 D-04).",
    },
    {
      rule: "detail.minimum",
      contour: "point",
      reason:
        "A pencil point is a sharp tip by construction; the rule measures the wedge's local width (0.99 at the tip), and rounding it to 2 units would erase the point — the same class as the star tip documented in ADR-014 §8 rule 11.",
    },
  ],
};
