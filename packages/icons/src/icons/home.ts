/**
 * home — a chevron roof sitting on a rounded body.
 *
 * The roof's arms end at (4, 12) and (20, 12), which is exactly the body's outer
 * top corners, so the two shapes meet without a step. The body is a 14 x 8
 * centreline frame with a 2-unit stroke.
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const home: IconDefinition = {
  id: "home",
  family: "navigation",
  concept: "A rounded house: an inverted V roof over a hollow rectangular body.",
  contours: mergeShapes(
    pill([12, 4], [4, 12], { name: "left roof" }),
    pill([12, 4], [20, 12], { name: "right roof" }),
    frame({ x: 5, y: 12, width: 14, height: 8, radius: 2, name: "body" }),
  ).contours,
};
