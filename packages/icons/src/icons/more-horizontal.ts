/**
 * more-horizontal — three equal round dots on the centre line.
 *
 * Radius 1.75 with 6 units between centres leaves 2.5 units of clear space, so
 * the dots never merge at 16 px. The vertical mark is a quarter turn, not a
 * second set of numbers.
 */

import { disc, mergeShapes } from "../construct/index";
import type { IconDefinition, ComposedShape } from "../construct/types";

const DOT = 1.75;
const Y = 12;

export const moreHorizontalShape: ComposedShape = mergeShapes(
  [disc({ centre: [6, Y], radius: DOT, name: "left dot" })],
  [disc({ centre: [12, Y], radius: DOT, name: "middle dot" })],
  [disc({ centre: [18, Y], radius: DOT, name: "right dot" })],
);

export const moreHorizontal: IconDefinition = {
  id: "more-horizontal",
  family: "navigation",
  concept: "Three equal round dots in a row: the horizontal overflow mark.",
  contours: moreHorizontalShape.contours,
};
