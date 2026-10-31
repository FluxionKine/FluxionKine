/**
 * heart 鈥?a rounded heart outline with a matching counter-clockwise hole.
 *
 * Eight vertices, filleted except at the notch between the lobes (reflex, left
 * sharp by `polygon`). The hole is the same vertex list scaled about the centre,
 * which keeps it strictly inside by construction 鈥?the smallest gap sits at the
 * notch, where the scale factor decides the stroke width.
 */

import { polygon } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const CENTRE: Point = [12, 12];
const HOLE_SCALE = 0.47;

export const HEART_CENTRE: Point = CENTRE;
export const HEART_OUTLINE: readonly Point[] = [
  [12, 7.4],
  [8.6, 4.9],
  [5, 7.2],
  [5.4, 11],
  [12, 19.4],
  [18.6, 11],
  [19, 7.2],
  [15.4, 4.9],
];

/** Per-vertex fillets: 0 at the notch, wide on the lobes, tight on the point. */
export const HEART_FILLETS: readonly number[] = [0, 2.2, 2.6, 2.2, 1.2, 2.2, 2.6, 2.2];

const inner: Point[] = HEART_OUTLINE.map((vertex) => [
  CENTRE[0] + (vertex[0] - CENTRE[0]) * HOLE_SCALE,
  CENTRE[1] + (vertex[1] - CENTRE[1]) * HOLE_SCALE,
]);

export const heart: IconDefinition = {
  id: "heart",
  family: "social",
  concept: "A heart outline: two rounded lobes above a point, with a hollow centre.",
  contours: [
    polygon({ name: "heart outer", points: HEART_OUTLINE, radius: HEART_FILLETS, anchors: [CENTRE] }),
    polygon({
      name: "heart hole",
      points: inner,
      radius: HEART_FILLETS.map((radius) => radius * HOLE_SCALE),
      clockwise: false,
      anchors: [CENTRE],
    }),
  ],
};
