/**
 * help-circle — the shared 8.5 ring with a question mark.
 *
 * The mark is three pieces: a 180° hook band of radius 2.5 over a short
 * diagonal stem and a dot. The hook's outer edge sits exactly 2 units inside
 * the ring's inner circle; the stem leaves from the hook's right end, and the
 * dot sits 2 units below the stem's cap.
 */

import { arcBand, disc, mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const helpCircle: IconDefinition = {
  id: "help-circle",
  family: "status",
  concept: "A circular ring enclosing a question mark: a hook, a short tail and a dot.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    arcBand({ centre: [12, 10], radius: 2.5, startAngle: 180, endAngle: 360, name: "hook" }),
    pill([14.5, 10], [12.5, 12.5], { name: "tail" }),
    [disc({ centre: [12, 16.5], radius: 1, name: "dot" })],
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "hook",
      reason:
        "The hook band is swept from 180 degrees, so it starts at its left end and its crown is the topmost point (ADR-014 D-04).",
    },
  ],
};
