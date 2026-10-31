/**
 * close — two capsules crossing at the centre at ±45°.
 *
 * Cap centres sit 7.5 units from (12, 12) along each diagonal, so the tips land
 * at 12 ± 8.5 and both caps stay inside the 2..22 safe area. The two arms
 * overlap in the middle; ADR-014 D-01 makes that a legal union.
 *
 * The first contour is the rising stroke (bottom-left to top-right) and the
 * second the falling one, matching the order the retired generator emitted.
 */

import { pill, polar } from "../construct/index";
import type { IconDefinition } from "../construct/types";

const CENTRE: readonly [number, number] = [12, 12];
const HALF = 7.5;

export const close: IconDefinition = {
  id: "close",
  family: "navigation",
  concept: "Two bars crossing at the centre at plus and minus 45 degrees, fully rounded ends.",
  contours: [
    // A 45° diagonal's cap centres are irrational, so the design key the grid
    // rule checks is the centre both strokes pivot on (ADR-014 D-03).
    pill(polar(CENTRE, 225, HALF), polar(CENTRE, 45, HALF), {
      name: "rising stroke",
      anchors: [CENTRE],
    }),
    pill(polar(CENTRE, 135, HALF), polar(CENTRE, 315, HALF), {
      name: "falling stroke",
      anchors: [CENTRE],
    }),
  ],
  waivers: [
    {
      rule: "start.canonical",
      contour: "falling stroke",
      reason:
        "A 45-degree capsule has its topmost point at one end and its leftmost at the other, so no start point can be both; the construct starts at the cap tangent (ADR-014 D-04).",
    },
  ],
};
