/**
 * link — two open chain links, drawn as arc bands and staggered on the diagonal.
 *
 * Each link is a 270° arc band of radius 5 with round caps, so it is a C rather
 * than a closed ring: a stroked set cannot show two interlocking loops (the
 * second link's band would cross the first link's hole, which ADR-014 D-01
 * forbids), and the previous single closed link read as an empty capsule at
 * 16 px. The upper arc opens to the south-east, the lower one to the north-west:
 * the two openings face each other along the diagonal, and the bands overlap in
 * the waist, so the mark reads as two links rather than as a broken ring.
 *
 * Centres (8, 8) and (16, 16) with radius 5 put the outer edge exactly on the
 * 2..22 safe area; every anchor is a design key on the 0.5 grid.
 */

import { arcBand, mergeShapes } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const link: IconDefinition = {
  id: "link",
  family: "action",
  concept: "Two open chain links, each a 3/4 arc band, staggered along the diagonal.",
  contours: mergeShapes(
    arcBand({
      centre: [8, 8],
      radius: 5,
      startAngle: 90,
      endAngle: 360,
      name: "upper link",
    }),
    arcBand({
      centre: [16, 16],
      radius: 5,
      startAngle: 270,
      endAngle: 540,
      name: "lower link",
    }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "upper link",
      reason:
        "The open link is swept from the south end of its gap, so it starts at the cap rather than at the topmost point of the arc (ADR-014 D-04). The lower link starts at its topmost point and needs no waiver.",
    },
  ],
};
