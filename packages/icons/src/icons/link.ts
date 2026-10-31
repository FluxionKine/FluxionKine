/**
 * link — a single chain link: one horizontal stadium ring.
 *
 * The stroke is a `frame` whose centreline box is 16 x 6 with a 2-unit radius,
 * so the outer outline is 18 x 8 and the hole 14 x 4 — a closed loop with a
 * 2-unit band. Two interlocking loops cannot be drawn in a stroked set: the
 * second link's band would cross the first link's hole, which ADR-014 D-01
 * forbids, so the mark is one link, the smallest honest reading of the concept.
 */

import { frame } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const link: IconDefinition = {
  id: "link",
  family: "action",
  concept: "A single chain link: a closed stadium-shaped loop drawn as a 2-unit stroke.",
  contours: frame({ x: 4, y: 9, width: 16, height: 6, radius: 2, name: "link" }),
};
