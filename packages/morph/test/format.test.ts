import { describe, expect, it } from "vitest";

import { DEFAULT_PRECISION, MAX_PRECISION, formatNumber } from "../src/format";
import { resolvePrecision, resolveSamples } from "../src/options";

describe("formatNumber: ADR-010 rule set", () => {
  it("prints integers without a decimal part", () => {
    expect(formatNumber(0, 3)).toBe("0");
    expect(formatNumber(1, 3)).toBe("1");
    expect(formatNumber(-42, 3)).toBe("-42");
    expect(formatNumber(1000, 3)).toBe("1000");
  });

  it("strips trailing fractional zeros", () => {
    expect(formatNumber(1.5, 3)).toBe("1.5");
    expect(formatNumber(1.25, 3)).toBe("1.25");
    expect(formatNumber(0.75, 3)).toBe(".75");
    expect(formatNumber(-1.5, 3)).toBe("-1.5");
  });

  it("omits the leading zero below 1", () => {
    expect(formatNumber(0.5, 3)).toBe(".5");
    expect(formatNumber(-0.25, 3)).toBe("-.25");
    expect(formatNumber(0.001, 3)).toBe(".001");
    expect(formatNumber(-0.125, 3)).toBe("-.125");
  });

  it("writes -0 and sub-precision magnitudes as 0", () => {
    expect(formatNumber(-0, 3)).toBe("0");
    expect(formatNumber(0, 0)).toBe("0");
    expect(formatNumber(-0.0004, 3)).toBe("0");
    expect(formatNumber(0.0004, 3)).toBe("0");
  });

  it("rounds to the requested precision", () => {
    expect(formatNumber(1.23456, 3)).toBe("1.235");
    expect(formatNumber(1.23456, 2)).toBe("1.23");
    expect(formatNumber(1.23456, 0)).toBe("1");
    expect(formatNumber(9.9999, 3)).toBe("10");
    expect(formatNumber(-1.23456, 3)).toBe("-1.235");
  });

  it("rounds the scaled value, like Math.round(v * 10^p) (documented rule)", () => {
    // 2.675 is 2.674999… in binary; scaling by 100 lands above the tie, so this
    // formatter prints 2.68 where toFixed(2) prints 2.67. The rule the tests
    // pin is Math.round(v * 10^p) / 10^p, which the round-trip test asserts.
    expect(formatNumber(2.675, 2)).toBe("2.68");
    for (const value of [0.1 + 0.2, 1 / 3, 2.675, 1.005, 123.456789]) {
      for (const precision of [0, 1, 2, 3]) {
        const expected = String(Math.round(value * 10 ** precision) / 10 ** precision);
        expect(Number(formatNumber(value, precision))).toBe(Number(expected));
      }
    }
  });

  it("supports precision 0 and the maximum precision", () => {
    expect(formatNumber(12.7, 0)).toBe("13");
    expect(formatNumber(0.123456789012, MAX_PRECISION)).toBe(".123456789012");
  });

  it("never emits scientific notation", () => {
    expect(formatNumber(1e21, 0)).toBe("1000000000000000000000");
    expect(formatNumber(1e21, 3)).toBe("1000000000000000000000");
    expect(formatNumber(1e-7, 8)).toBe(".0000001");
    expect(formatNumber(1.5e-7, 8)).toBe(".00000015");
    expect(formatNumber(-1e21, 0)).toBe("-1000000000000000000000");
    for (const value of [1e21, 1e-7, 1.5e-7, 1e15, 123456789.123456]) {
      expect(formatNumber(value, 6)).not.toMatch(/e/i);
    }
  });

  it("is deterministic", () => {
    for (const value of [0.1 + 0.2, 1 / 3, -1 / 3, 123.456789]) {
      expect(formatNumber(value, 3)).toBe(formatNumber(value, 3));
    }
  });

  it("round-trips through Number()", () => {
    const values = [0, 1, -1, 0.5, -0.25, 1.23456, -9.87654, 123.456, 0.001, 1e-7, 1e21];
    for (const precision of [0, 1, 2, 3, 6, 12]) {
      for (const value of values) {
        const text = formatNumber(value, precision);
        const expected = Math.round(value * 10 ** precision) / 10 ** precision;
        // `===` rather than Object.is: ADR-010 prints -0 as "0", and +0 === -0.
        expect(Number(text) === expected, `formatNumber(${value}, ${precision}) = ${text}`).toBe(true);
      }
    }
  });

  it("writes non-finite values as 0 so a frame never emits NaN", () => {
    expect(formatNumber(Number.NaN, 3)).toBe("0");
    expect(formatNumber(Number.POSITIVE_INFINITY, 3)).toBe("0");
    expect(formatNumber(Number.NEGATIVE_INFINITY, 3)).toBe("0");
  });

  it("rejects an out-of-range precision", () => {
    expect(() => formatNumber(1, -1)).toThrow(RangeError);
    expect(() => formatNumber(1, 1.5)).toThrow(RangeError);
    expect(() => formatNumber(1, MAX_PRECISION + 1)).toThrow(RangeError);
  });
});

describe("option resolution", () => {
  it("defaults samples to the geometry default and precision to 3", () => {
    expect(resolveSamples(undefined)).toBe(64);
    expect(resolvePrecision(undefined)).toBe(DEFAULT_PRECISION);
    expect(DEFAULT_PRECISION).toBe(3);
  });

  it("accepts valid options", () => {
    expect(resolveSamples(1)).toBe(1);
    expect(resolveSamples(256)).toBe(256);
    expect(resolvePrecision(0)).toBe(0);
    expect(resolvePrecision(12)).toBe(12);
  });

  it("rejects invalid options", () => {
    for (const samples of [0, -1, 1.5, Number.NaN]) {
      expect(() => resolveSamples(samples)).toThrow(RangeError);
    }
    for (const precision of [-1, 13, 2.5, Number.NaN]) {
      expect(() => resolvePrecision(precision)).toThrow(RangeError);
    }
  });
});
