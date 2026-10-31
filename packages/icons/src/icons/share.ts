/**
 * share — one round node on the left joined to two on the right.
 *
 * The two 2-unit links start at the same node, so their caps coincide and the
 * three dots read as one connected mark. Discs keep the shared circle
 * construction; the diagonal links are the only strokes with inherited starts.
 */

import { disc, mergeShapes, pill } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const share: IconDefinition = {
  id: "share",
  family: "action",
  concept: "Three round nodes joined by two diagonal links: the share network.",
  contours: mergeShapes(
    [disc({ centre: [6, 12], radius: 1.5, name: "left node" })],
    [disc({ centre: [18, 6], radius: 1.5, name: "upper node" })],
    [disc({ centre: [18, 18], radius: 1.5, name: "lower node" })],
    pill([6, 12], [18, 6], { name: "upper link" }),
    pill([6, 12], [18, 18], { name: "lower link" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      reason:
        "The upper link is drawn from the shared left node out to the upper node, so it starts at the junction rather than at its own cap apex (ADR-014 D-04).",
    },
  ],
};
