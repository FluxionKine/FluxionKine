/**
 * Option resolution shared by the planner and the plan cache (M3-01).
 *
 * Validation happens once, at planning time, so the options are plain values by
 * the time a frame calls `sample(t)`.
 */

import { DEFAULT_SAMPLES } from "@fluxionkine/geometry";

import { DEFAULT_PRECISION, MAX_PRECISION } from "./format";
import type { MorphOutput, MorphRotation, MorphSampling } from "./types";

/** Point-count strategy used when `options.sampling` is omitted. */
export const DEFAULT_SAMPLING: MorphSampling = "fixed";

/** Output segment type used when `options.output` is omitted. */
export const DEFAULT_OUTPUT: MorphOutput = "polyline";

/** Rotation mode used when `options.rotation` is omitted. */
export const DEFAULT_ROTATION: MorphRotation = "none";

/**
 * `options.samples`, defaulting to the geometry package's default (64).
 *
 * @throws {RangeError} when the value is not a positive integer.
 */
export function resolveSamples(value: number | undefined): number {
  if (value === undefined) {
    return DEFAULT_SAMPLES;
  }
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`samples must be a positive integer, received ${value}`);
  }
  return value;
}

/**
 * `options.precision`, defaulting to ADR-010's runtime tier (3 decimals).
 *
 * @throws {RangeError} outside `0..12`.
 */
export function resolvePrecision(value: number | undefined): number {
  if (value === undefined) {
    return DEFAULT_PRECISION;
  }
  if (!Number.isInteger(value) || value < 0 || value > MAX_PRECISION) {
    throw new RangeError(`precision must be an integer in 0..${MAX_PRECISION}, received ${value}`);
  }
  return value;
}

/**
 * `options.sampling`, defaulting to `"fixed"` so existing plans are unchanged.
 *
 * @throws {RangeError} for anything but `"fixed"` / `"adaptive"` (JS callers).
 */
export function resolveSampling(value: MorphSampling | undefined): MorphSampling {
  if (value === undefined) {
    return DEFAULT_SAMPLING;
  }
  if (value !== "fixed" && value !== "adaptive") {
    throw new RangeError(`sampling must be "fixed" or "adaptive", received ${String(value)}`);
  }
  return value;
}

/**
 * `options.output`, defaulting to `"polyline"`.
 *
 * @throws {RangeError} for anything but `"polyline"` / `"bezier"` (JS callers).
 */
export function resolveOutput(value: MorphOutput | undefined): MorphOutput {
  if (value === undefined) {
    return DEFAULT_OUTPUT;
  }
  if (value !== "polyline" && value !== "bezier") {
    throw new RangeError(`output must be "polyline" or "bezier", received ${String(value)}`);
  }
  return value;
}

/**
 * `options.rotation`, defaulting to `"none"` so existing plans are unchanged.
 *
 * @throws {RangeError} for anything but `"none"` / `"auto"` (JS callers).
 */
export function resolveRotation(value: MorphRotation | undefined): MorphRotation {
  if (value === undefined) {
    return DEFAULT_ROTATION;
  }
  if (value !== "none" && value !== "auto") {
    throw new RangeError(`rotation must be "none" or "auto", received ${String(value)}`);
  }
  return value;
}
