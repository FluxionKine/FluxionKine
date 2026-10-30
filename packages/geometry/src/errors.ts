/**
 * Typed errors thrown by the path-data front end.
 *
 * Geometry rejects input it cannot represent instead of silently producing a
 * wrong shape (ADR-005): unsupported commands and malformed path data are
 * errors, degenerate geometry is not.
 */

/** The path data is malformed. `position` is the 0-based offset of the offender. */
export class PathSyntaxError extends Error {
  /** 0-based offset of the offending character or command in the source string. */
  readonly position: number;

  constructor(message: string, position: number) {
    super(`${message} (at offset ${position})`);
    this.name = "PathSyntaxError";
    this.position = position;
  }
}

/**
 * The path uses a command this engine does not implement yet.
 *
 * v0.1 only rejects arcs (`A`/`a`); they need third-party SVGs and are deferred
 * (ADR-005). The class extends `PathSyntaxError` so a single `catch` around
 * parsing covers rejected input, while callers that want to report "this file
 * needs arcs" can test for the subclass first.
 */
export class UnsupportedPathCommandError extends PathSyntaxError {
  /** The rejected command letter, e.g. `"A"`. */
  readonly command: string;

  constructor(command: string, position: number) {
    super(`Unsupported path command "${command}": arcs are out of scope for v0.1`, position);
    this.name = "UnsupportedPathCommandError";
    this.command = command;
  }
}
