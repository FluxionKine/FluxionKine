import { describe, expect, it } from "vitest";

import { PathSyntaxError, UnsupportedPathCommandError } from "../src/errors";
import { PATH_COMMAND_ARITY, tokenizePathData } from "../src/path/lexer";
import type { PathCommandLetter, PathNumberToken } from "../src/path/lexer";

/** Extracts only the numeric values, in order. */
function numbersOf(d: string): number[] {
  return tokenizePathData(d).flatMap((token) => (token.kind === "number" ? [token.value] : []));
}

/** Extracts only the command letters, in order. */
function commandsOf(d: string): string[] {
  return tokenizePathData(d).flatMap((token) => (token.kind === "command" ? [token.command] : []));
}

/** Runs `fn` and returns whatever it threw. */
function capture(fn: () => void): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected the function to throw");
}

describe("tokenizePathData: commands", () => {
  it("tokenizes every supported letter, both cases", () => {
    const source =
      "M0 0 L1 1 H1 V1 C1 1 1 1 1 1 S1 1 1 1 Q1 1 1 1 T1 1 Z " +
      "m0 0 l1 1 h1 v1 c1 1 1 1 1 1 s1 1 1 1 q1 1 1 1 t1 1 z";
    expect(commandsOf(source)).toEqual([
      "M", "L", "H", "V", "C", "S", "Q", "T", "Z",
      "m", "l", "h", "v", "c", "s", "q", "t", "z",
    ]);
  });

  it("has an arity for every supported letter", () => {
    const letters: PathCommandLetter[] = [
      "M", "m", "L", "l", "H", "h", "V", "v", "C", "c", "S", "s", "Q", "q", "T", "t", "Z", "z",
    ];
    expect(Object.keys(PATH_COMMAND_ARITY).sort()).toEqual([...letters].sort());
    expect(PATH_COMMAND_ARITY.C).toBe(6);
    expect(PATH_COMMAND_ARITY.Z).toBe(0);
  });

  it("records the offset of each token", () => {
    const tokens = tokenizePathData("M0 0 L10 10");
    expect(tokens.map((token) => token.position)).toEqual([0, 1, 3, 5, 6, 9]);
  });
});

describe("tokenizePathData: numbers", () => {
  it("reads the Illustrator compact form from the task card", () => {
    // "M0.4.5-0.4-0.2" -> [0.4, 0.5, -0.4, -0.2]
    expect(numbersOf("M0.4.5-0.4-0.2")).toEqual([0.4, 0.5, -0.4, -0.2]);
  });

  it("splits on a leading minus sign without a separator", () => {
    expect(numbersOf("M10-10")).toEqual([10, -10]);
    expect(numbersOf("M-0.4-0.2")).toEqual([-0.4, -0.2]);
  });

  it("splits on a leading decimal point without a separator", () => {
    expect(numbersOf("M0.4.5")).toEqual([0.4, 0.5]);
    expect(numbersOf(".5.5")).toEqual([0.5, 0.5]);
  });

  it("reads exponents and keeps the exponent sign", () => {
    expect(numbersOf("M1e-3 2E+2")).toEqual([0.001, 200]);
    expect(numbersOf("M1e3")).toEqual([1000]);
    // The minus after the exponent starts the next number, not a new exponent.
    expect(numbersOf("M1e-3-4")).toEqual([0.001, -4]);
  });

  it("accepts a trailing decimal point", () => {
    expect(numbersOf("M5. 6.")).toEqual([5, 6]);
  });

  it("accepts whitespace, newlines and commas as separators", () => {
    expect(numbersOf("M0,0\nL10,\t10\r\n")).toEqual([0, 0, 10, 10]);
  });

  it("accepts omitted separators around command letters", () => {
    const tokens = tokenizePathData("M0 0L10 10");
    expect(tokens).toHaveLength(6);
    expect(commandsOf("M0 0L10 10")).toEqual(["M", "L"]);
    expect(numbersOf("M0 0L10 10")).toEqual([0, 0, 10, 10]);
  });

  it("returns an empty stream for empty input", () => {
    expect(tokenizePathData("")).toEqual([]);
    expect(tokenizePathData("   \n\t, ")).toEqual([]);
  });
});

describe("tokenizePathData: errors", () => {
  it("rejects arcs with a typed error carrying command and position", () => {
    const error = capture(() => tokenizePathData("M0 0 A10 10 0 0 1 20 20"));
    expect(error).toBeInstanceOf(UnsupportedPathCommandError);
    expect(error).toBeInstanceOf(PathSyntaxError);
    const unsupported = error as UnsupportedPathCommandError;
    expect(unsupported.command).toBe("A");
    expect(unsupported.position).toBe(5);
    expect(unsupported.message).toContain("A");
  });

  it("rejects relative arcs too", () => {
    const error = capture(() => tokenizePathData("m0 0 a10 10 0 0 1 20 20"));
    expect(error).toBeInstanceOf(UnsupportedPathCommandError);
    expect((error as UnsupportedPathCommandError).command).toBe("a");
    expect((error as UnsupportedPathCommandError).position).toBe(5);
  });

  it("rejects an illegal character with its position", () => {
    const error = capture(() => tokenizePathData("M0 0 X1 1"));
    expect(error).toBeInstanceOf(PathSyntaxError);
    expect(error).not.toBeInstanceOf(UnsupportedPathCommandError);
    expect((error as PathSyntaxError).position).toBe(5);

    const hash = capture(() => tokenizePathData("M0 0 #1 1"));
    expect(hash).toBeInstanceOf(PathSyntaxError);
    expect((hash as PathSyntaxError).position).toBe(5);
  });

  it("rejects a lone sign", () => {
    const error = capture(() => tokenizePathData("M0 0 +"));
    expect(error).toBeInstanceOf(PathSyntaxError);
    expect((error as PathSyntaxError).position).toBe(5);
  });

  it("rejects numbers that are not finite", () => {
    const error = capture(() => tokenizePathData("M1e999 0"));
    expect(error).toBeInstanceOf(PathSyntaxError);
    expect((error as PathSyntaxError).position).toBe(1);
  });

  it("carries the numeric value on number tokens", () => {
    const tokens = tokenizePathData("M12 -3.5");
    const first = tokens[1] as PathNumberToken;
    const second = tokens[2] as PathNumberToken;
    expect(first.value).toBe(12);
    expect(second.value).toBe(-3.5);
  });
});
