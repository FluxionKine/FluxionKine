/**
 * Option resolution shared by the planner and the plan cache (M3-01).
 *
 * Validation happens once, at planning time, so the options are plain numbers by
 * the time a frame calls `sample(t)`.
 */

import { DEFAULT_SAMPLES } from "@fluxionkine/geometry";

import { DEFAULT_PRECISION, MAX_PRECISION } from "./format";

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
