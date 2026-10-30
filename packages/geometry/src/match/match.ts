/**
 * Contour matching (M2-08).
 *
 * Outer contours pair with outer contours, holes with holes — never across,
 * because morphing a filled ring into a hole is meaningless (ADR-005). Within a
 * kind, pairing minimises a weighted sum of centroid distance and area
 * difference.
 *
 * Both terms are normalised by the group's own spread (largest centroid
 * distance, largest area) before weighting, otherwise a shape measured in
 * pixels would ignore area entirely and a shape measured in ems would ignore
 * distance. The default weights are 0.5 / 0.5.
 *
 * ## Solver
 *
 * Up to `exactLimit` contours per side (default 40) the assignment is solved
 * exactly with the Hungarian algorithm on a padded square matrix. Above that
 * the cost is `greedy`: cheapest pairs first. Either way the result reports
 * which solver ran, and unequal counts leave the surplus as `unmatched` for
 * M2-10 to collapse.
 *
 * The assignment is deterministic: ties break on the indices, and greedy sorts
 * on `(cost, from, to)`.
 */

import { signedArea } from "../measure/area";
import { centroid } from "../measure/centroid";
import { classifyContours } from "../measure/nesting";
import type { ContourNesting } from "../measure/nesting";
import type { Point, Shape } from "../types";

/** Which solver produced the pairing. */
export type MatchStrategy = "hungarian" | "greedy";

/** Solver selection. `auto` picks by `exactLimit` like the task card specifies. */
export type MatchSolver = "auto" | MatchStrategy;

export interface MatchOptions {
  /** Weight of the centroid-distance term. Default 0.5. */
  readonly centroidWeight?: number;
  /** Weight of the area-difference term. Default 0.5. */
  readonly areaWeight?: number;
  /** Points per contour for the outer/hole classification. Default 64. */
  readonly samples?: number;
  /** Largest group side solved exactly. Default 40. */
  readonly exactLimit?: number;
  /** Force a solver, mainly for tests and diagnostics. Default `"auto"`. */
  readonly solver?: MatchSolver;
}

/** One from -> to pairing and the cost that produced it. */
export interface ContourMatch {
  /** Index into the `from` shape's contours. */
  readonly from: number;
  /** Index into the `to` shape's contours. */
  readonly to: number;
  readonly cost: number;
}

export interface MatchResult {
  readonly matches: readonly ContourMatch[];
  /** `from` contours left over (surplus), ascending. */
  readonly unmatchedFrom: readonly number[];
  /** `to` contours left over (surplus), ascending. */
  readonly unmatchedTo: readonly number[];
  readonly strategy: MatchStrategy;
  /** Sum of the matched pairs' costs. */
  readonly totalCost: number;
  /** Outer/hole classification used for grouping, aligned with `from.contours`. */
  readonly fromNesting: readonly ContourNesting[];
  /** Outer/hole classification used for grouping, aligned with `to.contours`. */
  readonly toNesting: readonly ContourNesting[];
}

/** Cost used for a padded (non-)assignment; far above any real cost. */
const PADDING_COST: number = 1e6;

function validateWeights(centroidWeight: number, areaWeight: number): void {
  if (!Number.isFinite(centroidWeight) || centroidWeight < 0) {
    throw new RangeError(`centroidWeight must be finite and >= 0, received ${centroidWeight}`);
  }
  if (!Number.isFinite(areaWeight) || areaWeight < 0) {
    throw new RangeError(`areaWeight must be finite and >= 0, received ${areaWeight}`);
  }
}

/**
 * Hungarian algorithm (O(n³), shortest augmenting paths with potentials).
 *
 * `cost` must be square; returns `assignment[row] = column`.
 */
function hungarian(cost: readonly (readonly number[])[]): number[] {
  const size = cost.length;
  if (size === 0) {
    return [];
  }
  const u = new Float64Array(size + 1);
  const v = new Float64Array(size + 1);
  const p = new Int32Array(size + 1);
  const way = new Int32Array(size + 1);
  const infinity = Number.POSITIVE_INFINITY;

  for (let i = 1; i <= size; i += 1) {
    p[0] = i;
    let column = 0;
    const minv = new Float64Array(size + 1).fill(infinity);
    const used = new Uint8Array(size + 1);

    do {
      used[column] = 1;
      const row = p[column] ?? 0;
      let delta = infinity;
      let nextColumn = 0;
      for (let j = 1; j <= size; j += 1) {
        if (used[j] === 1) {
          continue;
        }
        const current = (cost[row - 1]?.[j - 1] ?? infinity) - (u[row] ?? 0) - (v[j] ?? 0);
        if (current < (minv[j] ?? infinity)) {
          minv[j] = current;
          way[j] = column;
        }
        if ((minv[j] ?? infinity) < delta) {
          delta = minv[j] ?? infinity;
          nextColumn = j;
        }
      }
      for (let j = 0; j <= size; j += 1) {
        if (used[j] === 1) {
          const row2 = p[j] ?? 0;
          u[row2] = (u[row2] ?? 0) + delta;
          v[j] = (v[j] ?? 0) - delta;
        } else {
          minv[j] = (minv[j] ?? infinity) - delta;
        }
      }
      column = nextColumn;
    } while ((p[column] ?? 0) !== 0);

    do {
      const previousColumn = way[column] ?? 0;
      p[column] = p[previousColumn] ?? 0;
      column = previousColumn;
    } while (column !== 0);
  }

  const assignment: number[] = new Array<number>(size).fill(-1);
  for (let j = 1; j <= size; j += 1) {
    const row = (p[j] ?? 0) - 1;
    if (row >= 0 && row < size) {
      assignment[row] = j - 1;
    }
  }
  return assignment;
}

interface GroupInfo {
  readonly index: number;
  readonly centroid: Point;
  readonly area: number;
}

/**
 * Builds the dense cost matrix for one kind group, normalising each term by
 * the group's own maximum so the weights mean the same thing at any scale.
 */
function buildCostMatrix(
  fromGroup: readonly GroupInfo[],
  toGroup: readonly GroupInfo[],
  centroidWeight: number,
  areaWeight: number,
): number[][] {
  let maxDistance = 0;
  let maxArea = 0;
  for (const from of fromGroup) {
    maxArea = Math.max(maxArea, Math.abs(from.area));
    for (const to of toGroup) {
      const distance = Math.hypot(from.centroid[0] - to.centroid[0], from.centroid[1] - to.centroid[1]);
      if (distance > maxDistance) {
        maxDistance = distance;
      }
    }
  }
  for (const to of toGroup) {
    maxArea = Math.max(maxArea, Math.abs(to.area));
  }
  const distanceScale = maxDistance > 0 ? maxDistance : 1;
  const areaScale = maxArea > 0 ? maxArea : 1;

  return fromGroup.map((from) =>
    toGroup.map((to) => {
      const distance = Math.hypot(from.centroid[0] - to.centroid[0], from.centroid[1] - to.centroid[1]);
      return (
        centroidWeight * (distance / distanceScale) +
        areaWeight * (Math.abs(from.area - to.area) / areaScale)
      );
    }),
  );
}

/** Pairs cheapest-first; used above the exact limit and as a test baseline. */
function greedyAssignment(costs: readonly (readonly number[])[]): number[] {
  const rows = costs.length;
  const columns = rows > 0 ? (costs[0]?.length ?? 0) : 0;
  const entries: { row: number; column: number; cost: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      entries.push({ row, column, cost: costs[row]?.[column] ?? 0 });
    }
  }
  entries.sort((a, b) => a.cost - b.cost || a.row - b.row || a.column - b.column);

  const assignment: number[] = new Array<number>(rows).fill(-1);
  const usedColumns = new Uint8Array(columns);
  for (const entry of entries) {
    if (assignment[entry.row] !== -1 || usedColumns[entry.column] === 1) {
      continue;
    }
    assignment[entry.row] = entry.column;
    usedColumns[entry.column] = 1;
  }
  return assignment;
}

/** Solves one rectangular group, padding to a square for the Hungarian solver. */
function solveGroup(
  costs: readonly (readonly number[])[],
  solver: MatchStrategy,
): { row: number; column: number; cost: number }[] {
  const rows = costs.length;
  const columns = rows > 0 ? (costs[0]?.length ?? 0) : 0;
  if (rows === 0 || columns === 0) {
    return [];
  }

  if (solver === "greedy") {
    const assignment = greedyAssignment(costs);
    const pairs: { row: number; column: number; cost: number }[] = [];
    for (let row = 0; row < rows; row += 1) {
      const column = assignment[row] ?? -1;
      if (column >= 0) {
        pairs.push({ row, column, cost: costs[row]?.[column] ?? 0 });
      }
    }
    return pairs;
  }

  // Pad to a square: a padded cell must never beat a real pairing.
  const size = Math.max(rows, columns);
  const square: number[][] = [];
  for (let row = 0; row < size; row += 1) {
    const line: number[] = [];
    for (let column = 0; column < size; column += 1) {
      if (row < rows && column < columns) {
        line.push(costs[row]?.[column] ?? 0);
      } else if (row < rows || column < columns) {
        line.push(PADDING_COST);
      } else {
        line.push(0);
      }
    }
    square.push(line);
  }

  const assignment = hungarian(square);
  const pairs: { row: number; column: number; cost: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    const column = assignment[row] ?? -1;
    if (column >= 0 && column < columns) {
      pairs.push({ row, column, cost: costs[row]?.[column] ?? 0 });
    }
  }
  return pairs;
}

/**
 * Matches the contours of two shapes.
 *
 * @throws {RangeError} for negative or non-finite weights, a non-positive
 *   `exactLimit`, or invalid `samples` (propagated from classification).
 */
export function matchContours(from: Shape, to: Shape, options?: MatchOptions): MatchResult {
  const centroidWeight = options?.centroidWeight ?? 0.5;
  const areaWeight = options?.areaWeight ?? 0.5;
  const exactLimit = options?.exactLimit ?? 40;
  const requestedSolver = options?.solver ?? "auto";
  validateWeights(centroidWeight, areaWeight);
  if (!Number.isInteger(exactLimit) || exactLimit < 1) {
    throw new RangeError(`exactLimit must be a positive integer, received ${exactLimit}`);
  }

  const nestingOptions = options?.samples === undefined ? undefined : { samples: options.samples };
  const fromNesting = classifyContours(from, nestingOptions);
  const toNesting = classifyContours(to, nestingOptions);

  const fromInfo: GroupInfo[] = from.contours.map((contour, index) => ({
    index,
    centroid: centroid(contour),
    area: signedArea(contour),
  }));
  const toInfo: GroupInfo[] = to.contours.map((contour, index) => ({
    index,
    centroid: centroid(contour),
    area: signedArea(contour),
  }));

  const matches: ContourMatch[] = [];
  const matchedFrom = new Uint8Array(from.contours.length);
  const matchedTo = new Uint8Array(to.contours.length);
  let usedGreedy = false;
  let usedExact = false;

  for (const isHole of [false, true]) {
    const fromIndices = from.contours
      .map((_, index) => index)
      .filter((index) => (fromNesting[index]?.isHole ?? false) === isHole);
    const toIndices = to.contours
      .map((_, index) => index)
      .filter((index) => (toNesting[index]?.isHole ?? false) === isHole);

    const fromGroup = fromIndices.flatMap((index) => {
      const info = fromInfo[index];
      return info === undefined ? [] : [info];
    });
    const toGroup = toIndices.flatMap((index) => {
      const info = toInfo[index];
      return info === undefined ? [] : [info];
    });

    if (fromGroup.length === 0 || toGroup.length === 0) {
      continue;
    }

    const costs = buildCostMatrix(fromGroup, toGroup, centroidWeight, areaWeight);
    const solver: MatchStrategy =
      requestedSolver !== "auto"
        ? requestedSolver
        : Math.max(fromGroup.length, toGroup.length) <= exactLimit
          ? "hungarian"
          : "greedy";
    if (solver === "greedy") {
      usedGreedy = true;
    } else {
      usedExact = true;
    }

    for (const pair of solveGroup(costs, solver)) {
      const fromIndex = fromGroup[pair.row]?.index;
      const toIndex = toGroup[pair.column]?.index;
      if (fromIndex === undefined || toIndex === undefined) {
        continue;
      }
      matches.push({ from: fromIndex, to: toIndex, cost: pair.cost });
      matchedFrom[fromIndex] = 1;
      matchedTo[toIndex] = 1;
    }
  }

  matches.sort((a, b) => a.from - b.from || a.to - b.to);

  const unmatchedFrom: number[] = [];
  for (let index = 0; index < matchedFrom.length; index += 1) {
    if (matchedFrom[index] !== 1) {
      unmatchedFrom.push(index);
    }
  }
  const unmatchedTo: number[] = [];
  for (let index = 0; index < matchedTo.length; index += 1) {
    if (matchedTo[index] !== 1) {
      unmatchedTo.push(index);
    }
  }

  let totalCost = 0;
  for (const match of matches) {
    totalCost += match.cost;
  }

  return {
    matches,
    unmatchedFrom,
    unmatchedTo,
    strategy: usedGreedy ? "greedy" : usedExact ? "hungarian" : "hungarian",
    totalCost,
    fromNesting,
    toNesting,
  };
}
