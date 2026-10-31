/**
 * The icon model (ADR-014 §6).
 *
 * A geometric `Contour` alone is not enough to build and validate an icon set:
 * the writer needs to know nothing else, but the validator needs the contour's
 * *role* and the design keys the author placed on the grid. Both travel with
 * the contour, so a definition is self-describing and the validator never has
 * to guess geometry from geometry.
 *
 * Why the role is metadata and not derived: `classifyContours` decides outer
 * versus hole from nesting depth, and an overlapping union (the two arms of ✕)
 * has a representative point that sits inside the other arm — it would be
 * classified as a hole. ADR-014 D-01 makes the union legal and the role the
 * construct's responsibility.
 */

import type { Contour, Point } from "@fluxionkine/geometry";

/**
 * Outer contours are clockwise (`signedArea > 0`, y-down space); holes are
 * counter-clockwise, so nonzero fill punches them out (ADR-005, spec §4.2).
 */
export type ContourRole = "outer" | "hole";

/** One closed contour plus the metadata the writer and validator need. */
export interface ContourSpec {
  readonly role: ContourRole;
  /** Human name for validation reports, e.g. `"top bar"`. */
  readonly name: string;
  /** Geometry in final, absolute coordinates. */
  readonly contour: Contour;
  /**
   * Design keys — cap centres, arc endpoints, corners, polygon vertices — that
   * the 0.5-grid rule applies to (ADR-014 D-03). Derived control points are
   * deliberately absent.
   */
  readonly anchors: readonly Point[];
}

/** An ordered list of contours: the unit `compose` and `write` operate on. */
export interface ComposedShape {
  readonly contours: readonly ContourSpec[];
}

/**
 * A justified exception to one advisory rule (ADR-014 §9).
 *
 * Waivers exist to keep the validator's warnings meaningful: a deviation that
 * the geometry cannot avoid — a capsule that starts at its cap tangent point, a
 * pupil that cannot clear two units in a six-unit opening — is recorded once,
 * with its reason, and reported as `info` instead of `warning`.
 *
 * Only the advisory rules of ADR-014 §8 (the ones that are warnings and never
 * errors) may be waived; a waiver on anything else is itself an error.
 */
export interface Waiver {
  /** Rule id from `WAIVABLE_RULES`, e.g. `"start.canonical"`. */
  readonly rule: string;
  /**
   * Only waive findings about this contour, by its `ContourSpec.name`. Without
   * it the waiver covers every finding of that rule on the icon.
   */
  readonly contour?: string;
  /** Why the deviation is intended. Required, and must not be blank. */
  readonly reason: string;
}

/** A named icon: a composed shape plus the manifest metadata. */
export interface IconDefinition extends ComposedShape {
  /** kebab-case file stem and manifest `id`. */
  readonly id: string;
  /** Icon family, e.g. `"navigation"`. */
  readonly family: string;
  /** One sentence: what the mark depicts and how it is built. */
  readonly concept: string;
  /** Explicit, justified exceptions to advisory rules (ADR-014 §9). */
  readonly waivers?: readonly Waiver[];
}
