/**
 * x-circle — the shared 8.5 ring with two crossing strokes.
 *
 * The strokes are 6 units long, centred on the ring's centre; their caps end
 * 2.26 units inside the ring's inner circle, just above the 2-unit minimum.
 * They overlap at the centre, which D-01 makes a legal union.
 */

import { mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const xCircle: IconDefinition = {
  id: "x-circle",
  family: "status",
  concept: "A circular ring with two diagonal strokes crossing inside it.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    pill([9, 9], [15, 15], { name: "falling stroke" }),
    pill([15, 9], [9, 15], { name: "rising stroke" }),
  ).contours,
};
