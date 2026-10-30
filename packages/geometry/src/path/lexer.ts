/**
 * Path-data lexer (M2-01).
 *
 * Covers the SVG path grammar subset the engine needs: `M m L l H h V v C c
 * S s Q q T t Z z`. Arcs (`A`/`a`) are rejected with a typed error (ADR-005
 * keeps them out of v0.1).
 *
 * The scanner is hand-written rather than one big regular expression over the
 * whole string so that Illustrator's compact number forms come out exactly the
 * way the SVG BNF describes them: a number ends at the first character that
 * cannot continue it, so `-0.4-0.2` is two numbers (the second starts with a
 * sign) and `0.4.5` is two numbers (the second starts with a decimal point).
 * Separators between tokens (whitespace, newline, comma) are optional — the
 * grammar allows omitting them wherever the token boundary is unambiguous.
 *
 * The lexer does not group numbers with commands and does not check arity;
 * that is `path/normalize.ts`'s job.
 */

import { PathSyntaxError, UnsupportedPathCommandError } from "../errors";

/** Command letters accepted by the lexer. */
export type PathCommandLetter =
  | "M"
  | "m"
  | "L"
  | "l"
  | "H"
  | "h"
  | "V"
  | "v"
  | "C"
  | "c"
  | "S"
  | "s"
  | "Q"
  | "q"
  | "T"
  | "t"
  | "Z"
  | "z";

export interface PathCommandToken {
  readonly kind: "command";
  readonly command: PathCommandLetter;
  /** 0-based offset of the command letter in the source string. */
  readonly position: number;
}

export interface PathNumberToken {
  readonly kind: "number";
  readonly value: number;
  /** 0-based offset of the first character of the number. */
  readonly position: number;
}

export type PathToken = PathCommandToken | PathNumberToken;

/** Argument count of every supported command (0 for `Z`/`z`). */
export const PATH_COMMAND_ARITY: Record<PathCommandLetter, number> = {
  M: 2,
  m: 2,
  L: 2,
  l: 2,
  H: 1,
  h: 1,
  V: 1,
  v: 1,
  C: 6,
  c: 6,
  S: 4,
  s: 4,
  Q: 4,
  q: 4,
  T: 2,
  t: 2,
  Z: 0,
  z: 0,
};

const SUPPORTED_COMMANDS: ReadonlySet<string> = new Set<string>([
  "M",
  "m",
  "L",
  "l",
  "H",
  "h",
  "V",
  "v",
  "C",
  "c",
  "S",
  "s",
  "Q",
  "q",
  "T",
  "t",
  "Z",
  "z",
]);

/**
 * SVG number: `sign? (digit+ "." digit* | "." digit+) (("e"|"E") sign? digit+)?`
 *
 * Sticky (`/y`) so it can only match at `lastIndex`, which is what makes the
 * compact forms work: after `0.4` the scanner tries again at `.5`.
 */
const NUMBER_PATTERN: RegExp = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;

function isSeparatorCode(code: number): boolean {
  // space, tab, LF, FF, CR, comma — the SVG whitespace set plus the comma.
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d || code === 0x2c;
}

function isLetterCode(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

function isSupportedCommand(letter: string): letter is PathCommandLetter {
  return SUPPORTED_COMMANDS.has(letter);
}

/**
 * Tokenizes path data into a flat stream of command letters and numbers.
 *
 * @throws {UnsupportedPathCommandError} on `A` / `a`, carrying the command and
 *   its offset.
 * @throws {PathSyntaxError} on any character that cannot start a token, on a
 *   number that is not finite, and on any other unsupported command letter.
 */
export function tokenizePathData(d: string): PathToken[] {
  const tokens: PathToken[] = [];
  const sourceLength = d.length;
  let i = 0;

  while (i < sourceLength) {
    const code = d.charCodeAt(i);

    if (isSeparatorCode(code)) {
      i += 1;
      continue;
    }

    if (isLetterCode(code)) {
      const letter = d[i] ?? "";
      if (letter === "A" || letter === "a") {
        throw new UnsupportedPathCommandError(letter, i);
      }
      if (!isSupportedCommand(letter)) {
        throw new PathSyntaxError(`Unexpected character "${letter}"`, i);
      }
      tokens.push({ kind: "command", command: letter, position: i });
      i += 1;
      continue;
    }

    NUMBER_PATTERN.lastIndex = i;
    const match = NUMBER_PATTERN.exec(d);
    if (match === null) {
      throw new PathSyntaxError(`Unexpected character "${d[i] ?? ""}"`, i);
    }
    const raw = match[0];
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      throw new PathSyntaxError(`Number "${raw}" is out of range`, i);
    }
    tokens.push({ kind: "number", value, position: i });
    i += raw.length;
  }

  return tokens;
}
