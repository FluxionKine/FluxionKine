/**
 * Perimeter (M2-07).
 *
 * Uses exactly the polyline that `resampleContour` reports as `arcLength`, so
 * `perimeter(contour) === resampleContour(contour).arcLength` for every contour
 * — one flattening, one answer, with the error bound documented in
 * `sample/resample.ts` (0.01 % of the perimeter).
 */

import { flattenContour } from "../internal/pieces";
import type { Contour } from "../types";

/** Arc length of a contour in user units. `0` for degenerate contours. */
export function perimeter(contour: Contour): number {
  return flattenContour(contour).length;
}
