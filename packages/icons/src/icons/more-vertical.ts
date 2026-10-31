/**
 * more-vertical — three equal round dots on the centre column.
 *
 * Built from the same disc parameters as `more-horizontal` rather than rotated:
 * a circle starts at its topmost point, so a quarter turn would move every
 * start off its canonical apex and raise a warning for no visual gain
 * (ADR-014 D-04). The dot is symmetric, so the two marks cannot drift.
 */

import { disc, mergeShapes } from "../construct/index";
import type { IconDefinition } from "../construct/types";

const DOT = 1.75;
const X = 12;

export const moreVertical: IconDefinition = {
  id: "more-vertical",
  family: "navigation",
  concept: "Three equal round dots in a column: the vertical overflow mark.",
  contours: mergeShapes(
    [disc({ centre: [X, 6], radius: DOT, name: "top dot" })],
    [disc({ centre: [X, 12], radius: DOT, name: "middle dot" })],
    [disc({ centre: [X, 18], radius: DOT, name: "bottom dot" })],
  ).contours,
};
