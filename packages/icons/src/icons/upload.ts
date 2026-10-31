/**
 * upload — `download` mirrored across the horizontal centre line.
 *
 * The pilot's tray-arrow construction turned upright: the mirror reverses
 * winding in `mirrorShape`, roles survive, and the two marks stay one family.
 */

import { mirrorShape } from "../construct/index";
import type { IconDefinition } from "../construct/types";
import { download } from "./download";

export const upload: IconDefinition = {
  id: "upload",
  family: "action",
  concept: "An upward arrow with a shallow V head below a top tray.",
  contours: mirrorShape(download, "y", 12).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The mark is download mirrored across the centre line, so every start point stays where the original stroke began (now the opposite end) (ADR-014 D-04).",
    },
  ],
};
