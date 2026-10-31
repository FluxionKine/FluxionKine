/**
 * folder — a rounded folder body with a tab on its top edge.
 *
 * The tab is a short horizontal capsule lying **on** the body's top stroke: it
 * sticks up two units and merges into the outer stroke, so it never touches the
 * hole. That is the same join the bell's lip and the trash's lid use.
 */

import { frame, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const folder: IconDefinition = {
  id: "folder",
  family: "object",
  concept: "A rounded folder body with a short tab rising from its top-left edge.",
  contours: mergeShapes(
    frame({ x: 3, y: 8, width: 18, height: 12, radius: 2, name: "body" }),
    pill([5, 6], [10, 6], { name: "tab" }),
  ).contours,
};
