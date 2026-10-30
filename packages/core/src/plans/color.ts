/**
 * Color plan (ADR-001, ADR-002, task card M3-05).
 *
 * Accepts the v0.1 subset: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb(...)`
 * and `rgba(...)` with numeric, comma- or space-separated components (with `/`
 * before alpha). Color names, `hsl()` and `oklch()` are out of scope (B-08) and
 * throw a typed `MotionParameterError`.
 *
 * Interpolation is linear in **gamma-encoded sRGB** — the channels exactly as
 * written, with no linear-light conversion — plus linear alpha.
 *
 * Out-of-range progress (ADR-002): extrapolate first, then clamp channels to
 * [0, 255] and alpha to [0, 1]; a finite `t` never produces `NaN`. Numeric input
 * channels outside those ranges are legal CSS and are clamped on output too.
 *
 * Output is `rgba(r, g, b, a)`: integer channels, alpha rounded to three
 * decimals, deterministic for a given pair of colors.
 */

import type { MotionPlan } from "../types";
import { MotionParameterError } from "../internal/errors";

/** Internally every component, alpha included, lives in [0, 255]. */
type Channels = readonly [number, number, number, number];

const COLOR =
  /^(?:#([\da-f]{3,8})|rgba?\(\s*(-?[\d.]+)\s*[,\s]\s*(-?[\d.]+)\s*[,\s]\s*(-?[\d.]+)\s*(?:[,/]\s*(-?[\d.]+))?\s*\))$/;

function parseColor(input: string): Channels {
  const match = COLOR.exec(input.trim().toLowerCase());
  if (match !== null) {
    const hex = match[1];
    if (hex !== undefined) {
      let digits = hex;
      if (digits.length < 6) {
        // 3/4-digit shorthand: each digit expands to a byte (f -> ff).
        digits = digits.replace(/./g, "$&$&");
      }
      if (digits.length === 6 || digits.length === 8) {
        const packed = parseInt(digits, 16);
        return digits.length === 6
          ? [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255, 255]
          : [(packed >>> 24) & 255, (packed >>> 16) & 255, (packed >>> 8) & 255, packed & 255];
      }
    } else {
      const red = Number(match[2]);
      const green = Number(match[3]);
      const blue = Number(match[4]);
      const alpha = match[5] === undefined ? 255 : Number(match[5]) * 255;
      if (isFinite(red) && isFinite(green) && isFinite(blue) && isFinite(alpha)) {
        return [red, green, blue, alpha];
      }
    }
  }

  throw new MotionParameterError(`Unsupported color "${input}"`);
}

const clamp255 = (value: number): number => (value > 255 ? 255 : value < 0 ? 0 : value);
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Create a plan that interpolates between two CSS colors.
 *
 * Interpolation is linear in **gamma-encoded sRGB** (channels as written, no
 * linearization) plus alpha, per task card M3-05. Progress outside [0, 1] is
 * extrapolated and then clamped (ADR-002).
 */
export function createColorPlan(from: string, to: string): MotionPlan<string> {
  const start = parseColor(from);
  const end = parseColor(to);

  return {
    sample: (t: number): string => {
      const channels = start.map((value, index) =>
        clamp255(value * (1 - t) + (end[index] as number) * t),
      );
      return `rgba(${Math.round(channels[0] as number)}, ${Math.round(
        channels[1] as number,
      )}, ${Math.round(channels[2] as number)}, ${round3((channels[3] as number) / 255)})`;
    },
  };
}
