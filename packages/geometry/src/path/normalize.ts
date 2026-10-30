/**
 * Normalization of path data into absolute, arc-free contours (M2-02).
 *
 * Turns the token stream into `Contour[]`:
 *
 * - relative coordinates become absolute;
 * - `H`/`V` become `L`;
 * - `S` becomes `C`, reflecting the previous cubic's second control point
 *   (or the current point when the preceding segment was not a cubic);
 * - `Q` becomes `C` by exact degree elevation;
 * - `T` reflects the previous quadratic control point and then becomes `C`;
 * - `Z` closes the contour and rewinds the current point to the sub-path start;
 * - a sub-path with no drawable segment becomes an empty contour flagged
 *   `degenerate` — the parser never throws on one (the corpus contains such
 *   icons, e.g. `M35.9,32.5`).
 *
 * Smooth-command fallbacks follow the SVG specification: the reflection point
 * is the current point whenever the preceding segment is not of the matching
 * kind.
 */

import { PathSyntaxError } from "../errors";
import type { Contour, Point, Segment } from "../types";
import { PATH_COMMAND_ARITY, tokenizePathData } from "./lexer";
import type { PathCommandLetter, PathCommandToken, PathToken } from "./lexer";

/** Two thirds, the exact degree-elevation factor from quadratic to cubic. */
const TWO_THIRDS: number = 2 / 3;

/**
 * Accumulates normalized segments into contours.
 *
 * Kept as a class so the mutable parsing state (current point, reflected
 * controls, open sub-path) is explicit and cannot go stale between calls.
 */
class SubpathBuilder {
  private readonly contours: Contour[] = [];
  private segments: Segment[] = [];
  private drawable: boolean = false;
  private closed: boolean = false;
  private open: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private cx: number = 0;
  private cy: number = 0;
  private prevCubicControl: Point | null = null;
  private prevQuadControl: Point | null = null;

  /** Current point, the anchor for relative coordinates. */
  get current(): Point {
    return [this.cx, this.cy];
  }

  moveTo(x: number, y: number): void {
    this.flush();
    this.open = true;
    this.startX = x;
    this.startY = y;
    this.cx = x;
    this.cy = y;
    this.segments.push({ type: "M", to: [x, y] });
    this.drawable = false;
    this.closed = false;
    this.prevCubicControl = null;
    this.prevQuadControl = null;
  }

  lineTo(x: number, y: number): void {
    this.ensureOpen();
    this.segments.push({ type: "L", to: [x, y] });
    this.drawable = true;
    this.cx = x;
    this.cy = y;
    this.prevCubicControl = null;
    this.prevQuadControl = null;
  }

  curveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    this.ensureOpen();
    this.segments.push({ type: "C", c1: [c1x, c1y], c2: [c2x, c2y], to: [x, y] });
    this.drawable = true;
    this.cx = x;
    this.cy = y;
    this.prevCubicControl = [c2x, c2y];
    this.prevQuadControl = null;
  }

  /** `S`: reflect the previous cubic control point, then draw a cubic. */
  smoothCurveTo(c2x: number, c2y: number, x: number, y: number): void {
    const previous = this.prevCubicControl;
    const c1x = previous === null ? this.cx : 2 * this.cx - previous[0];
    const c1y = previous === null ? this.cy : 2 * this.cy - previous[1];
    this.curveTo(c1x, c1y, c2x, c2y, x, y);
  }

  /** `Q`: exact degree elevation to a cubic. */
  quadTo(qx: number, qy: number, x: number, y: number): void {
    const p0x = this.cx;
    const p0y = this.cy;
    const c1x = p0x + TWO_THIRDS * (qx - p0x);
    const c1y = p0y + TWO_THIRDS * (qy - p0y);
    const c2x = x + TWO_THIRDS * (qx - x);
    const c2y = y + TWO_THIRDS * (qy - y);
    this.curveTo(c1x, c1y, c2x, c2y, x, y);
    // A following `S` must not reflect an elevated quadratic (the spec only
    // reflects a preceding cubic), while a following `T` reflects this
    // quadratic control point.
    this.prevCubicControl = null;
    this.prevQuadControl = [qx, qy];
  }

  /** `T`: reflect the previous quadratic control point, then elevate. */
  smoothQuadTo(x: number, y: number): void {
    const previous = this.prevQuadControl;
    const qx = previous === null ? this.cx : 2 * this.cx - previous[0];
    const qy = previous === null ? this.cy : 2 * this.cy - previous[1];
    this.quadTo(qx, qy, x, y);
  }

  close(): void {
    if (!this.open) {
      return;
    }
    if (this.drawable) {
      this.segments.push({ type: "Z" });
    }
    this.closed = true;
    this.cx = this.startX;
    this.cy = this.startY;
    this.prevCubicControl = null;
    this.prevQuadControl = null;
    this.flush();
  }

  finish(): Contour[] {
    this.flush();
    return this.contours;
  }

  /** Starts a sub-path at the current point when a drawing command appears
   * without a preceding moveto (legal after `Z`). */
  private ensureOpen(): void {
    if (this.open) {
      return;
    }
    this.open = true;
    this.startX = this.cx;
    this.startY = this.cy;
    this.segments.push({ type: "M", to: [this.cx, this.cy] });
    this.drawable = false;
    this.closed = false;
  }

  private flush(): void {
    if (!this.open) {
      return;
    }
    this.contours.push({
      segments: this.drawable ? this.segments : [],
      closed: this.closed,
      degenerate: !this.drawable,
    });
    this.segments = [];
    this.open = false;
    this.drawable = false;
    this.closed = false;
  }
}

function repeatedCommand(command: PathCommandLetter): PathCommandLetter {
  // Extra coordinate pairs after a moveto are implicit linetos.
  if (command === "M") {
    return "L";
  }
  if (command === "m") {
    return "l";
  }
  return command;
}

function readArguments(
  tokens: readonly PathToken[],
  start: number,
  arity: number,
  commandToken: PathCommandToken,
): number[] {
  const values: number[] = [];
  for (let k = 0; k < arity; k += 1) {
    const token = tokens[start + k];
    if (token === undefined || token.kind !== "number") {
      throw new PathSyntaxError(
        `Command "${commandToken.command}" expects ${arity} numbers but found ${values.length}`,
        commandToken.position,
      );
    }
    values.push(token.value);
  }
  return values;
}

function applyCommand(builder: SubpathBuilder, command: PathCommandLetter, values: readonly number[]): void {
  switch (command) {
    case "M":
      builder.moveTo(values[0] ?? 0, values[1] ?? 0);
      break;
    case "m": {
      const [x, y] = builder.current;
      builder.moveTo(x + (values[0] ?? 0), y + (values[1] ?? 0));
      break;
    }
    case "L":
      builder.lineTo(values[0] ?? 0, values[1] ?? 0);
      break;
    case "l": {
      const [x, y] = builder.current;
      builder.lineTo(x + (values[0] ?? 0), y + (values[1] ?? 0));
      break;
    }
    case "H":
      builder.lineTo(values[0] ?? 0, builder.current[1]);
      break;
    case "h": {
      const [x, y] = builder.current;
      builder.lineTo(x + (values[0] ?? 0), y);
      break;
    }
    case "V":
      builder.lineTo(builder.current[0], values[0] ?? 0);
      break;
    case "v": {
      const [x, y] = builder.current;
      builder.lineTo(x, y + (values[0] ?? 0));
      break;
    }
    case "C":
      builder.curveTo(
        values[0] ?? 0, values[1] ?? 0,
        values[2] ?? 0, values[3] ?? 0,
        values[4] ?? 0, values[5] ?? 0,
      );
      break;
    case "c": {
      const [x, y] = builder.current;
      builder.curveTo(
        x + (values[0] ?? 0), y + (values[1] ?? 0),
        x + (values[2] ?? 0), y + (values[3] ?? 0),
        x + (values[4] ?? 0), y + (values[5] ?? 0),
      );
      break;
    }
    case "S":
      builder.smoothCurveTo(values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 0);
      break;
    case "s": {
      const [x, y] = builder.current;
      builder.smoothCurveTo(
        x + (values[0] ?? 0), y + (values[1] ?? 0),
        x + (values[2] ?? 0), y + (values[3] ?? 0),
      );
      break;
    }
    case "Q":
      builder.quadTo(values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 0);
      break;
    case "q": {
      const [x, y] = builder.current;
      builder.quadTo(
        x + (values[0] ?? 0), y + (values[1] ?? 0),
        x + (values[2] ?? 0), y + (values[3] ?? 0),
      );
      break;
    }
    case "T":
      builder.smoothQuadTo(values[0] ?? 0, values[1] ?? 0);
      break;
    case "t": {
      const [x, y] = builder.current;
      builder.smoothQuadTo(x + (values[0] ?? 0), y + (values[1] ?? 0));
      break;
    }
    case "Z":
    case "z":
      builder.close();
      break;
  }
}

/**
 * Normalizes a token stream into absolute contours.
 *
 * @throws {PathSyntaxError} when the data does not start with a moveto, when a
 *   command is missing arguments, or when a number appears where a command is
 *   required (after `Z`, or outside any command).
 * @throws {UnsupportedPathCommandError} propagated from the lexer for `A`/`a`.
 */
export function normalizeTokens(tokens: readonly PathToken[]): Contour[] {
  const builder = new SubpathBuilder();
  let i = 0;
  let isFirstCommand = true;

  while (i < tokens.length) {
    const token = tokens[i];
    if (token === undefined) {
      break;
    }
    if (token.kind !== "command") {
      throw new PathSyntaxError(`Expected a path command but found the number ${token.value}`, token.position);
    }
    if (isFirstCommand && token.command !== "M" && token.command !== "m") {
      throw new PathSyntaxError(
        `Path data must start with "M" or "m" but found "${token.command}"`,
        token.position,
      );
    }
    isFirstCommand = false;
    i += 1;

    const arity = PATH_COMMAND_ARITY[token.command];
    if (arity === 0) {
      builder.close();
      continue;
    }

    let command: PathCommandLetter = token.command;
    for (;;) {
      applyCommand(builder, command, readArguments(tokens, i, arity, token));
      i += arity;
      const next = tokens[i];
      if (next === undefined || next.kind !== "number") {
        break;
      }
      command = repeatedCommand(command);
    }
  }

  return builder.finish();
}

/** Convenience wrapper: lex + normalize. */
export function normalizePathData(d: string): Contour[] {
  return normalizeTokens(tokenizePathData(d));
}
