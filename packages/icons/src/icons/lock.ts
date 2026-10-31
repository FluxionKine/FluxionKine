/**
 * lock — a body frame under a closed shackle.
 *
 * The shackle is a half ring of centreline radius 4 centred at (12, 10.5); its
 * round caps land inside the body's top stroke. Both edges of the body sit on
 * the half-unit grid: outer 5..19 x 9.5..18.5.
 */

import { arcBand, frame, mergeShapes } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const lock: IconDefinition = {
  id: "lock",
  family: "action",
  concept: "A padlock: a rounded body with a closed semicircular shackle above it.",
  contours: mergeShapes(
    frame({ x: 6, y: 10.5, width: 12, height: 7, radius: 2, name: "body" }),
    arcBand({ centre: [12, 10.5], radius: 4, startAngle: 180, endAngle: 360, name: "shackle" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "shackle",
      reason:
        "The shackle band is swept from 180 degrees, so it starts at its left leg and its crown is the topmost point (ADR-014 D-04).",
    },
  ],
};
