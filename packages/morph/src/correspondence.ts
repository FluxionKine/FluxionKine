/**
 * Explicit contour correspondence (ADR-015).
 *
 * The automatic matcher decides what morphs into what from geometry alone. A
 * caller that *knows* the intent — the icon set does, its manifest carries a
 * `contourMap` — can hand the plan a table instead, which is then obeyed
 * literally: pair, disappear, appear. Providing a table skips `matchContours`
 * (and `classifyContours`, whose outer/hole guess misfires on overlapping
 * unions, ADR-014 D-01) completely.
 *
 * Validation happens in two stages on purpose:
 *
 * 1. `normalizeCorrespondence` checks the table's *shape* — array, object,
 *    non-negative integers or null, not both null — and produces the plan-cache
 *    key. It needs no geometry, so it runs before path parsing and a malformed
 *    table never reaches the cache.
 * 2. `resolveCorrespondence` checks it against the two shapes — bounds,
 *    duplicates, missing indices — once the contour counts are known.
 *
 * Both throw `MorphCorrespondenceError`, a `RangeError` subclass. It is
 * deliberately **not** re-exported from `index.ts`, following the precedent set
 * by `packages/core/src/internal/errors.ts`: the public surface grows by exactly
 * one optional field. Callers detect it by `error.name`.
 */

import type { Shape } from "@fluxionkine/geometry";

import type { ContourLink } from "./types";

/** A correspondence table that is missing a contour, repeats one, or is out of range. */
export class MorphCorrespondenceError extends RangeError {
  /** Index of the offending link; `-1` when the table as a whole is wrong. */
  readonly link: number;

  constructor(message: string, link: number = -1) {
    super(message);
    this.name = "MorphCorrespondenceError";
    this.link = link;
  }
}

/** One normalized link: the three states of ADR-015 §1, tagged for the planner. */
export type CorrespondenceEntry =
  | { readonly kind: "pair"; readonly from: number; readonly to: number }
  | { readonly kind: "vanish"; readonly from: number }
  | { readonly kind: "appear"; readonly to: number };

/** A structurally valid table plus its cache key. Complete only after resolution. */
export interface CorrespondenceTable {
  readonly entries: readonly CorrespondenceEntry[];
  /** Injective serialization of the table, used in the plan-cache key (ADR-015 §7). */
  readonly key: string;
}

/** Separators that cannot occur inside a decimal index. */
const LINK_SEPARATOR: string = "\u0001";

function readSide(link: Record<string, unknown>, side: "from" | "to", index: number): number | null {
  const value = link[side];
  if (value === null) {
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new MorphCorrespondenceError(
      `correspondence[${index}].${side} must be a non-negative integer or null, received ${String(value)}`,
      index,
    );
  }
  return value;
}

/**
 * Checks the table's shape and tags each link.
 *
 * @throws {MorphCorrespondenceError} for a non-array, a non-object link, an
 *   invalid index, or a link with neither side.
 */
export function normalizeCorrespondence(links: readonly ContourLink[]): CorrespondenceTable {
  if (!Array.isArray(links)) {
    throw new MorphCorrespondenceError(
      `correspondence must be an array of links, received ${typeof links}`,
    );
  }

  const entries: CorrespondenceEntry[] = [];
  const keys: string[] = [];
  links.forEach((raw, index) => {
    if (typeof raw !== "object" || raw === null) {
      throw new MorphCorrespondenceError(
        `correspondence[${index}] must be an object with from and to`,
        index,
      );
    }
    const link = raw as unknown as Record<string, unknown>;
    const from = readSide(link, "from", index);
    const to = readSide(link, "to", index);
    if (from === null && to === null) {
      throw new MorphCorrespondenceError(
        `correspondence[${index}] has neither a from nor a to index`,
        index,
      );
    }

    if (from === null) {
      entries.push({ kind: "appear", to: to as number });
    } else if (to === null) {
      entries.push({ kind: "vanish", from });
    } else {
      entries.push({ kind: "pair", from, to });
    }
    keys.push(`${from === null ? "-" : String(from)}>${to === null ? "-" : String(to)}`);
  });

  return { entries, key: keys.join(LINK_SEPARATOR) };
}

function collectMissing(seen: readonly boolean[]): number[] {
  const missing: number[] = [];
  for (let index = 0; index < seen.length; index += 1) {
    if (seen[index] !== true) {
      missing.push(index);
    }
  }
  return missing;
}

/**
 * Checks the table against the two shapes and returns the entries in table
 * order, ready for the planner.
 *
 * @throws {MorphCorrespondenceError} for an out-of-range index, a duplicate on
 *   either side, or a contour with no entry.
 */
export function resolveCorrespondence(
  table: CorrespondenceTable,
  from: Shape,
  to: Shape,
): readonly CorrespondenceEntry[] {
  const fromCount = from.contours.length;
  const toCount = to.contours.length;
  const seenFrom = new Array<boolean>(fromCount).fill(false);
  const seenTo = new Array<boolean>(toCount).fill(false);
  /** `from` index -> link index that claimed it, for duplicate messages. */
  const ownerFrom = new Map<number, number>();
  const ownerTo = new Map<number, number>();

  table.entries.forEach((entry, index) => {
    if (entry.kind !== "appear") {
      if (entry.from >= fromCount) {
        throw new MorphCorrespondenceError(
          `correspondence[${index}].from is ${entry.from}, but the from shape has ${fromCount} contours`,
          index,
        );
      }
      const owner = ownerFrom.get(entry.from);
      if (owner !== undefined) {
        throw new MorphCorrespondenceError(
          `correspondence[${index}].from ${entry.from} is already mapped by correspondence[${owner}]`,
          index,
        );
      }
      ownerFrom.set(entry.from, index);
      seenFrom[entry.from] = true;
    }

    if (entry.kind !== "vanish") {
      if (entry.to >= toCount) {
        throw new MorphCorrespondenceError(
          `correspondence[${index}].to is ${entry.to}, but the to shape has ${toCount} contours`,
          index,
        );
      }
      const owner = ownerTo.get(entry.to);
      if (owner !== undefined) {
        throw new MorphCorrespondenceError(
          `correspondence[${index}].to ${entry.to} is already mapped by correspondence[${owner}]`,
          index,
        );
      }
      ownerTo.set(entry.to, index);
      seenTo[entry.to] = true;
    }
  });

  const missingFrom = collectMissing(seenFrom);
  if (missingFrom.length > 0) {
    throw new MorphCorrespondenceError(
      `the from shape has contours with no entry: ${missingFrom.join(", ")}`,
    );
  }
  const missingTo = collectMissing(seenTo);
  if (missingTo.length > 0) {
    throw new MorphCorrespondenceError(
      `the to shape has contours with no entry: ${missingTo.join(", ")}`,
    );
  }

  return table.entries;
}
