/**
 * user — a ring head over a semicircular shoulder band.
 *
 * The head is a 3-unit-centreline ring at (12, 7); the shoulders are a half
 * ring of centreline radius 6 centred at (12, 20). Two units of clear space
 * between them keeps the figure readable at 16 px.
 */

import { arcBand, mergeShapes, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const user: IconDefinition = {
  id: "user",
  family: "social",
  concept: "A circular head above a half-ring of shoulders.",
  contours: mergeShapes(
    ring({ centre: [12, 7], radius: 3, name: "head" }),
    arcBand({ centre: [12, 20], radius: 6, startAngle: 180, endAngle: 360, name: "shoulders" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "shoulders",
      reason:
        "The shoulder band is swept from 180 degrees at its left attachment, so it starts at that cap and its topmost point is on the arc (ADR-014 D-04).",
    },
  ],
};
