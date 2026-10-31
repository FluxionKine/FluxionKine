/**
 * check-circle — the shared 8.5 ring with a check inside.
 *
 * The check is the pilot mark's two-capsule construction, shortened so both
 * free ends stay 2 units inside the ring's inner circle. The long stroke starts
 * at the joint, the same inherited start the free-standing check has.
 */

import { mergeShapes, pill, ring } from "../construct/index";
import type { IconDefinition } from "../construct/types";

export const checkCircle: IconDefinition = {
  id: "check-circle",
  family: "status",
  concept: "A circular ring with a check mark inside it.",
  contours: mergeShapes(
    ring({ centre: [12, 12], radius: 8.5, name: "circle" }),
    pill([8.5, 12.5], [10.5, 14.5], { name: "short stroke" }),
    pill([10.5, 14.5], [15.5, 10], { name: "long stroke" }),
  ).contours,
  waivers: [
    {
      rule: "start.canonical",
      contour: "long stroke",
      reason:
        "The long stroke is drawn from the joint where it meets the short one, so it starts mid-mark instead of at its own cap apex (ADR-014 D-04).",
    },
  ],
};
