/**
 * Hand-written morph fixture pairs (M2-12).
 *
 * Every path below was written for this repository, by hand, from the SVG path
 * grammar and plain trigonometry (the five-point star is the standard
 * alternating outer/inner radius construction, radius 50/20). Nothing here is
 * copied, converted or derived from `references/icon300/` — see the clean-room
 * rules in section 1 of docs/tasks/v0.1-implementation-tasks.md.
 *
 * The catalogue covers, per the M2-12 task card:
 * circle <-> square, triangle <-> five-point star, donut (outer + hole),
 * multi sub-path <-> multi sub-path (same count), multi <-> fewer (count
 * mismatch), and a degenerate sub-path.
 */

/** A named pair of path-data strings, both parseable by `parsePathData`. */
export interface FixturePair {
  readonly name: string;
  /** Path data for the "from" shape. */
  readonly from: string;
  /** Path data for the "to" shape. */
  readonly to: string;
  /** Contours expected in the parsed `from` shape. */
  readonly fromContours: number;
  /** Contours expected in the parsed `to` shape. */
  readonly toContours: number;
}

/**
 * Circle of radius 50 centred on (50, 50), wound clockwise, written out with the
 * `κ = 0.5522847498` control offsets (`50 · κ = 27.61423749`).
 */
const CIRCLE_50: string =
  "M50,0 " +
  "C77.61423749,0 100,22.38576251 100,50 " +
  "C100,77.61423749 77.61423749,100 50,100 " +
  "C22.38576251,100 0,77.61423749 0,50 " +
  "C0,22.38576251 22.38576251,0 50,0 Z";

/** 80 x 80 square centred on (50, 50), clockwise. */
const SQUARE_80: string = "M10 10 H90 V90 H10 Z";

/** Three 20 x 20 squares, clockwise. */
const THREE_SQUARES: string = "M0 0 H20 V20 H0 Z M40 0 H60 V20 H40 Z M0 40 H20 V60 H0 Z";

/** Two 20 x 20 squares, clockwise, offset by (2, 2) from the first two above. */
const TWO_SQUARES: string = "M2 2 H22 V22 H2 Z M42 2 H62 V22 H42 Z";

/** Triangle pointing up, roughly centred on the origin. */
const TRIANGLE: string = "M0,-40 L44,25 L-44,25 Z";

/**
 * Five-point star: alternating outer radius 50 and inner radius 20 at 36°
 * steps, starting at the top point.
 */
const STAR: string =
  "M0,-50 L11.7557,-16.1803 L47.5528,-15.4508 L19.0211,6.1803 L29.3893,40.4508 " +
  "L0,50 L-11.7557,16.1803 L-47.5528,15.4508 L-19.0211,-6.1803 L-29.3893,-40.4508 Z";

/** Square with a square hole at its centre (outer clockwise, hole counter-clockwise). */
const SQUARE_DONUT: string = "M0 0 H100 V100 H0 Z M40 40 V60 H60 V40 Z";

/** Circle with a circular hole (outer clockwise, hole counter-clockwise). */
const CIRCLE_DONUT: string =
  "M50,0 " +
  "C77.61423749,0 100,22.38576251 100,50 " +
  "C100,77.61423749 77.61423749,100 50,100 " +
  "C22.38576251,100 0,77.61423749 0,50 " +
  "C0,22.38576251 22.38576251,0 50,0 Z " +
  "M50,35 " +
  "C41.715724698,35 35,41.715724698 35,50 " +
  "C35,58.284275302 41.715724698,65 50,65 " +
  "C58.284275302,65 65,58.284275302 65,50 " +
  "C65,41.715724698 58.284275302,35 50,35 Z";

/** Circle <-> square: same centroid, very different area and curvature. */
export const CIRCLE_TO_SQUARE: FixturePair = {
  name: "circle-to-square",
  from: CIRCLE_50,
  to: SQUARE_80,
  fromContours: 1,
  toContours: 1,
};

/** Triangle <-> five-point star: 3 points against 10, both near the origin. */
export const TRIANGLE_TO_STAR: FixturePair = {
  name: "triangle-to-star",
  from: TRIANGLE,
  to: STAR,
  fromContours: 1,
  toContours: 1,
};

/** Donut <-> donut: one outer contour plus one hole on each side. */
export const DONUT_PAIR: FixturePair = {
  name: "donut-to-donut",
  from: SQUARE_DONUT,
  to: CIRCLE_DONUT,
  fromContours: 2,
  toContours: 2,
};

/** Three squares <-> the same three squares, scrambled and offset. */
export const MULTI_TO_MULTI: FixturePair = {
  name: "multi-to-multi",
  from: THREE_SQUARES,
  to: "M42 2 H62 V22 H42 Z M2 42 H22 V62 H2 Z M2 2 H22 V22 H2 Z",
  fromContours: 3,
  toContours: 3,
};

/** Three squares <-> two squares: one surplus contour for the M2-10 fallback. */
export const MULTI_TO_FEWER: FixturePair = {
  name: "multi-to-fewer",
  from: THREE_SQUARES,
  to: TWO_SQUARES,
  fromContours: 3,
  toContours: 2,
};

/** A real square plus a lone moveto: the degenerate contour must survive. */
export const DEGENERATE_PAIR: FixturePair = {
  name: "degenerate",
  from: "M0 0 H100 V100 H0 Z M35.9,32.5",
  to: "M5 5 H95 V95 H5 Z",
  fromContours: 2,
  toContours: 1,
};

/** Every catalogue entry, in a stable order. */
export const ALL_FIXTURE_PAIRS: readonly FixturePair[] = [
  CIRCLE_TO_SQUARE,
  TRIANGLE_TO_STAR,
  DONUT_PAIR,
  MULTI_TO_MULTI,
  MULTI_TO_FEWER,
  DEGENERATE_PAIR,
];
