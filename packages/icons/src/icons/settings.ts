/**
 * settings — a six-lobed cog with a counter-clockwise hub.
 *
 * This is the set's stress test (ADR-014 §8, rule 12): twelve vertices, six
 * rounded tips and six sharp valleys. The tips turn 120°, so each fillet needs
 * two cubics — twelve in total, exactly the per-contour target. The valleys stay
 * sharp by construction (`polygon` leaves reflex corners alone), which keeps the
 * count inside the budget without lowering the tooth count.
 */

import { disc, polar, polygon } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const CENTRE: Point = [12, 12];
const TEETH = 6;
const TIP_RADIUS = 9.5;
const VALLEY_RADIUS = 6.2;

const vertices: Point[] = [];
const fillets: number[] = [];
for (let index = 0; index < TEETH; index += 1) {
  const tipAngle = -90 + index * (360 / TEETH);
  vertices.push(polar(CENTRE, tipAngle, TIP_RADIUS));
  fillets.push(1);
  vertices.push(polar(CENTRE, tipAngle + 180 / TEETH, VALLEY_RADIUS));
  fillets.push(0);
}

export const settings: IconDefinition = {
  id: "settings",
  family: "action",
  concept: "A cog: a six-lobed gear outline around a round hub.",
  contours: [
    polygon({
      name: "gear",
      points: vertices,
      radius: fillets,
      anchors: [CENTRE],
    }),
    disc({ centre: CENTRE, radius: 3, role: "hole", name: "hub" }),
  ],
};
