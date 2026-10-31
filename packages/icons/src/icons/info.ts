/**
 * info — a ring, a stem and a bullet.
 *
 * Three stacked elements with exactly two units of clearance: the bullet sits
 * 2.0 below the ring's inner edge, the stem 2.0 below the bullet and 2.0 above
 * the ring's inner edge again. That is the spec's minimum, not a round number
 * chosen by eye.
 */

import { disc, mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const info: IconDefinition = {
  id: "info",
  family: "status",
  concept: "A circle enclosing a small dot above a vertical stem.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    [disc({ centre: [12, 7.5], radius: 1, name: "bullet" })],
    [pill([12, 11.5], [12, 16.5], { name: "stem" })],
  ).contours,
};
