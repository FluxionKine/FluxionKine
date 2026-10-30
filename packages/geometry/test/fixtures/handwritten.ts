/**
 * Hand-written geometry fixtures.
 *
 * Every path below was written for this repository, by hand, from the SVG path
 * grammar. Nothing here is copied, converted or derived from
 * `references/icon300/` (commercially licensed material) or from any other
 * third-party icon set — see the clean-room rules in section 1 of
 * docs/tasks/v0.1-implementation-tasks.md.
 *
 * Coordinates are chosen so the expected numbers are easy to check by hand.
 */

/** 100 x 100 square, clockwise (positive signed area), starting at the origin. */
export const SQUARE_PATH: string = "M0 0 H100 V100 H0 Z";

/** Compound path: clockwise outer square + counter-clockwise inner hole. */
export const DONUT_PATH: string = "M0 0 H20 V20 H0 Z M5 5 V15 H15 V5 Z";

/** Three nested contours: outer (0..100), hole (20..80), island (35..65). */
export const NESTED_THREE_PATH: string =
  "M0 0 H100 V100 H0 Z " + "M20 20 V80 H80 V20 Z " + "M35 35 H65 V65 H35 Z";

/** Two disjoint squares, both wound clockwise. */
export const TWO_SQUARES_PATH: string = "M0 0 H10 V10 H0 Z M20 0 H30 V10 H20 Z";

/** Triangle with an 8-unit height, clockwise. */
export const TRIANGLE_PATH: string = "M0 0 L10 0 L5 8 Z";

/** Mixes C, S, Q, T and Z so normalization can be checked end to end. */
export const CURVY_PATH: string =
  "M10 10 C20 0 40 0 50 10 S80 20 90 10 Q100 0 110 10 T130 10 Z";

/** Illustrator-style omission of separators between numbers. */
export const COMPACT_NUMBERS_PATH: string = "M0.4.5-0.4-0.2";

/** A lone moveto: the corpus contains icons like this. */
export const DEGENERATE_PATH: string = "M35.9,32.5";

/** A lone moveto followed by a closepath. */
export const DEGENERATE_CLOSED_PATH: string = "M35.9,32.5 Z";

/**
 * Circle of radius 5 around the origin, wound counter-clockwise (negative
 * signed area) so that it can be used as a hole. Written out by hand with the
 * `κ = 0.5522847498` control offsets, i.e. `5 · κ = 2.761423749`.
 */
export const REVERSED_CIRCLE_5: string =
  "M0,-5 " +
  "C-2.761423749,-5 -5,-2.761423749 -5,0 " +
  "C-5,2.761423749 -2.761423749,5 0,5 " +
  "C2.761423749,5 5,2.761423749 5,0 " +
  "C5,-2.761423749 2.761423749,-5 0,-5 Z";
