/**
 * bell — a flared body, a lip and a clapper.
 *
 * The body is an arc band swept past a half turn (160° to 380°), so its ends
 * curve *outward* at the bottom instead of hanging straight down. That is the
 * flare which separates a bell from a dome: the first attempt used exactly 180°
 * and read as a hat, the second narrowed the lip but kept the vertical sides and
 * read as a mushroom.
 *
 * The lip overhangs the body by one unit either side, and the clapper hangs 2.5
 * units below it so it survives at 16 px. All three joins are overlaps.
 *
 * The declared design key is the arc's centre: the two ends are derived from the
 * centre, the radius and the sweep, exactly like a diagonal capsule's cap
 * centres (ADR-014 D-03).
 */

import { arcBand, disc, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

const CENTRE: readonly [number, number] = [12, 12];

export const bell: IconDefinition = {
  id: "bell",
  family: "social",
  concept: "A bell: a flared body over a lip, with a clapper hanging below.",
  contours: mergeShapes(
    arcBand({
      centre: CENTRE,
      radius: 5.5,
      startAngle: 160,
      endAngle: 380,
      name: "body",
      anchors: [CENTRE],
    }),
    pill([6.5, 14.5], [17.5, 14.5], { name: "lip" }),
    disc({ centre: [12, 16.5], radius: 1.5, name: "clapper" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "body",
      reason:
        "The body is an arc band swept 160 to 380 degrees and starts at its start angle, which is where the primitive places its first cap (ADR-014 D-04).",
    },
  ],
};
