/**
 * minus — a single horizontal capsule.
 *
 * Same span and weight as one arm of `plus`, so the two read as the same family
 * and morph into each other without a change of visual weight.
 */

import { pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const minus: IconDefinition = {
  id: "minus",
  family: "action",
  concept: "One horizontal bar, fully rounded ends, centred vertically.",
  contours: [pill([4, 12], [20, 12], { name: "bar" })],
};
