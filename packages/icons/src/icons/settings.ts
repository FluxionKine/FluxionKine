/**
 * settings 鈥?an eight-tooth cog with a round hub.
 *
 * Eight shallow teeth (9.5 tips, 7.2 valleys) read as a gear; the six deep lobes
 * this started with read as a flower. Only the tips are filleted, so the tooth
 * faces stay straight and the count stays at eight cubics 鈥?the valley corners
 * are reflex and `polygon` leaves them as drawn.
 *
 * This is still the set's complexity probe (ADR-014 搂8 rule 12): the most
 * vertices of any icon, and the reason the total-segment budget was worth
 * measuring rather than assuming.
 */

import { disc, polar, polygon } from "../construct/index";
import type { Point } from "@fluxionkine/geometry";
import type { IconDefinition } from "../construct/types";

const CENTRE: Point = [12, 12];
const TEETH = 8;
const TIP_RADIUS = 9.5;
const VALLEY_RADIUS = 7.6;

const vertices: Point[] = [];
const fillets: number[] = [];
for (let index = 0; index < TEETH; index += 1) {
  const tipAngle = -90 + index * (360 / TEETH);
  vertices.push(polar(CENTRE, tipAngle, TIP_RADIUS));
  fillets.push(0.5);
  vertices.push(polar(CENTRE, tipAngle + 180 / TEETH, VALLEY_RADIUS));
  fillets.push(0);
}

export const settings: IconDefinition = {
  id: "settings",
  family: "action",
  concept: "A cog: an eight-tooth gear outline around a round hub.",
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
