/**
 * stop-solid — the stop square, filled.
 *
 * Same centreline box, same 2-unit radius as `stop`; the frame's `solid` mode
 * returns the outer rounded rectangle only, so the mark is one filled square
 * instead of a 2-unit ring (ADR-014 §6 variant model).
 */

import { frame } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const stopSolid: IconDefinition = {
  id: "stop-solid",
  baseId: "stop",
  variant: "solid",
  family: "media",
  concept: "A filled rounded square: the solid stop mark for media controls.",
  contours: frame({ x: 6, y: 6, width: 12, height: 12, radius: 2, name: "square", solid: true }),
};
