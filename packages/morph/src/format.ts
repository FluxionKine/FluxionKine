/**
 * Number serialization for runtime path output (ADR-010).
 *
 * One rule set, precision as a parameter:
 *
 * 1. round to `10^-precision`;
 * 2. emit the shortest form — no trailing fractional zeros, no leading zero for
 *    magnitudes below 1 (`.5`, `-.25`), `-0` printed as `0`, never scientific
 *    notation;
 * 3. deterministic: same value + precision -> byte-identical string;
 * 4. round-trippable: `parsePathData` reads back exactly the rounded value.
 *
 * Implementation note: the digits are produced from integer arithmetic on
 * `Math.round(value · 10^p)` rather than from `toFixed`, because `toFixed` keeps
 * trailing zeros (ADR-010 rejects that: it inflates every frame's string) and
 * switches to exponential notation at 1e21.
 *
 * Rounding is therefore `Math.round(value · 10^p) / 10^p`, the usual JS rule. It
 * rounds the *scaled* double, so it can differ from `toFixed` by one unit in the
 * last place for values whose binary representation sits just below a decimal
 * tie: `2.675` is `2.674999…` in binary, `toFixed(2)` prints `2.67`, and this
 * formatter prints `2.68`.
 */

/** Precision used by the runtime tier when `options.precision` is omitted. */
export const DEFAULT_PRECISION: number = 3;

/** Largest supported precision (10^12 still leaves coordinates exact in a double). */
export const MAX_PRECISION: number = 12;

/** Expands a JS exponential string (`1e+21`, `1.5e-7`) into plain decimal. */
function expandExponential(text: string): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (match === null) {
    return text;
  }
  const sign = match[1] ?? "";
  const integerDigits = match[2] ?? "";
  const fractionDigits = match[3] ?? "";
  const exponent = Number(match[4] ?? "0");
  const digits = integerDigits + fractionDigits;
  const pointIndex = integerDigits.length + exponent;
  if (pointIndex <= 0) {
    return `${sign}0.${"0".repeat(-pointIndex)}${digits}`;
  }
  if (pointIndex >= digits.length) {
    return `${sign}${digits}${"0".repeat(pointIndex - digits.length)}`;
  }
  return `${sign}${digits.slice(0, pointIndex)}.${digits.slice(pointIndex)}`;
}

/**
 * Formats one coordinate.
 *
 * Non-finite values (which a finite `t` should never produce) are written as
 * `0` so that a frame can never emit an unparsable path; the invariant tests
 * assert finiteness separately.
 *
 * @throws {RangeError} when `precision` is not an integer in `0..12`.
 */
export function formatNumber(value: number, precision: number): string {
  if (!Number.isInteger(precision) || precision < 0 || precision > MAX_PRECISION) {
    throw new RangeError(`precision must be an integer in 0..${MAX_PRECISION}, received ${precision}`);
  }
  if (!Number.isFinite(value)) {
    return "0";
  }

  const factor = 10 ** precision;
  const scaled = Math.round(value * factor);
  if (!Number.isFinite(scaled) || scaled === 0) {
    // Covers -0, and every |value| below half a unit of the last decimal.
    return "0";
  }

  const negative = scaled < 0;
  const absolute = Math.abs(scaled);
  const integerPart = Math.floor(absolute / factor);
  const fractionPart = absolute - integerPart * factor;

  let integerText = String(integerPart);
  if (integerText.includes("e")) {
    integerText = expandExponential(integerText);
  }

  let fractionText = "";
  if (fractionPart > 0) {
    fractionText = String(fractionPart).padStart(precision, "0");
    let end = fractionText.length;
    while (end > 0 && fractionText.charCodeAt(end - 1) === 48) {
      end -= 1;
    }
    fractionText = fractionText.slice(0, end);
  }

  const sign = negative ? "-" : "";
  if (fractionText.length === 0) {
    return sign + integerText;
  }
  if (integerPart === 0) {
    return `${sign}.${fractionText}`;
  }
  return `${sign}${integerText}.${fractionText}`;
}
