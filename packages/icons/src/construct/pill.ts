/**
 * Pill (stadium): two endpoints plus a weight → one closed contour.
 *
 * The caps are semicircles of radius `weight / 2` centred on the endpoints, so
 * the shape's outer length is `|to − from| + weight`. Starts at the tangent point
 * on the start cap and runs clockwise (ADR-014 D-04: the start point is the
 * construct's choice, not the spec's topmost-leftmost rule).
 *
 * This is the primitive the retired `tooling/icons/generate-demo-icons.mjs`
 * hand-rolled. Its arithmetic — `n = (−u.y, u.x)`, `atan2(-n.y, -n.x)`, two
 * quarter turns per cap built from geometry's `KAPPA` — is reproduced here
 * exactly, which is what lets `menu` and `close` regenerate byte for byte.
 */

import type { Point, Segment } from "@fluxionkine/geometry";

import { closedContour } from "./contour";
import { DEFAULT_WEIGHT, add, arcSegments, normalize, scale, subtract } from "./points";
import type { ContourSpec } from "./types";

const HALF_TURN: number = Math.PI / 2;

export interface PillOptions {
  /** Full stroke weight in user units. Default 2. */
  readonly weight?: number;
  /** Name used in validation reports. Default `"pill"`. */
  readonly name?: string;
  /**
   * Design keys for the 0.5-grid check (ADR-014 D-03). Defaults to the two cap
   * centres — what the author literally places. Pass the centre instead when the
   * endpoints are derived from a polar construction: a 45° diagonal's cap
   * centres are irrational, and the design key is then the centre it pivots on.
   */
  readonly anchors?: readonly Point[];
}

/**
 * One capsule from cap centre `from` to cap centre `to`.
 *
 * @throws {RangeError} when the endpoints coincide or the weight is not
 *   positive and finite.
 */
export function pill(from: Point, to: Point, options?: PillOptions): ContourSpec {
  const weight = options?.weight ?? DEFAULT_WEIGHT;
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(`pill weight must be finite and > 0, received ${weight}`);
  }
  const axis = subtract(to, from);
  if (!(Math.hypot(axis[0], axis[1]) > 0)) {
    throw new RangeError("pill endpoints must not coincide");
  }

  const radius = weight / 2;
  const unit = normalize(axis);
  const normal: Point = [-unit[1], unit[0]];

  // Tangent points: A and D on the start cap, B on the end cap.
  const a = subtract(from, scale(normal, radius));
  const b = subtract(to, scale(normal, radius));
  const d = add(from, scale(normal, radius));

  // Angles pointing from each cap centre towards the tangent points. `atan2`
  // keeps the same argument order as the retired generator.
  const thetaB = Math.atan2(-normal[1], -normal[0]);
  const thetaD = Math.atan2(normal[1], normal[0]);

  const segments: Segment[] = [
    { type: "M", to: a },
    { type: "L", to: b },
    ...arcSegments(to, radius, thetaB, thetaB + HALF_TURN),
    ...arcSegments(to, radius, thetaB + HALF_TURN, thetaB + HALF_TURN + HALF_TURN),
    { type: "L", to: d },
    ...arcSegments(from, radius, thetaD, thetaD + HALF_TURN),
    ...arcSegments(from, radius, thetaD + HALF_TURN, thetaD + HALF_TURN + HALF_TURN),
    { type: "Z" },
  ];

  return {
    role: "outer",
    name: options?.name ?? "pill",
    contour: closedContour(segments),
    anchors: options?.anchors ?? [from, to],
  };
}
