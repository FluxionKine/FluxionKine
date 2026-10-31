/**
 * image — a picture frame with a sun and a mountain range.
 *
 * Both landscape pieces sit inside the frame's hole with the 2-unit clearance
 * the validator asks for. The frame is 16 x 14 (not larger) because
 * `ink.outlier` compares true covered area against the set median: the first
 * draft at 18 x 16 measured 175.6, 2.12x the median, and this one measures
 * about 154. The range's fillets blunt the peaks enough for
 * `detail.minimum`; its vertex list starts at the baseline so the polygon's
 * start is near the canonical topmost point.
 */

import { disc, frame, mergeShapes, polygon } from "../construct/index";
import type { IconDefinition } from "../construct/types";

const RANGE = [
  [16, 10.5],
  [17, 15.5],
  [7, 15.5],
  [10.5, 12.5],
  [13.5, 13],
] as const;
const RANGE_FILLETS = [2.2, 1.2, 1.2, 2.2, 0] as const;

export const image: IconDefinition = {
  id: "image",
  family: "object",
  concept: "A picture frame enclosing a sun above a two-peak mountain range.",
  contours: mergeShapes(
    frame({ x: 4, y: 5, width: 16, height: 14, radius: 2, name: "frame" }),
    [disc({ centre: [8.5, 9.5], radius: 1.4, name: "sun" })],
    polygon({
      name: "range",
      points: RANGE,
      radius: RANGE_FILLETS,
      solid: true,
      anchors: [RANGE[0], RANGE[1], RANGE[2]],
    }),
  ).contours,
};
