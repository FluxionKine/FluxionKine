/// <reference types="node" />
/**
 * B0/B1: measure the two rotation-interpolation candidates (ADR-016).
 *
 * This test is the evidence the ADR cites. It measures, on the five cases the
 * plan names, the two ways of turning a morph into a rotation:
 *
 * 1. `"per-contour"` — a closed-form 2D Procrustes angle per matched contour
 *    pair, about that pair's own centroid; centroid moves linearly, the
 *    residual interpolates linearly, the frame rotates by θ·t.
 * 2. `"shape"` — one θ and one centroid pair pooled over every matched contour,
 *    so the symbol turns as a single rigid body.
 *
 * Against the shipped point-wise linear interpolation, reported per case:
 * `inkRatio` on the gate's seven in-between frames, `angularMonotonicity` on
 * nine frames (B1), the per-pair rigid-fit error, the largest point travel, and
 * the median per-frame cost of building the path string.
 *
 * A separate sweep rotates one chevron by 5°…180° and records how far linear
 * interpolation drifts from the rigid result, which is what sets the `"auto"`
 * threshold in the ADR.
 */

import { parsePathData } from "@fluxionkine/geometry";
import type { Shape } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import { createMorphPlan } from "../src/index";
import type { ContourLink } from "../src/types";
import {
  ANGULAR_TOLERANCE_DEGREES,
  angularMonotonicity,
  buildRotationModel,
  coveredArea,
  fitRigid,
  framePath,
  iconShape,
  inkRatioOfAreas,
  linearRings,
  maxPointTravel,
  medianCallMs,
  mirrorX,
  mirrorY,
  prototypePairs,
  PROTOTYPE_SAMPLES,
  rotateShape,
  rotatedRings,
} from "./rotation-support";
import type { PreparedPair } from "../src/planner";
import type { RotationModel } from "./rotation-support";

/** Upper end of the gate's ink band (ADR-014): the prototype must not exceed it. */
const INK_MAX = 1.15;

/** The gate's seven in-between progresses (`packages/icons/src/quality.ts`). */
const INK_T_VALUES: readonly number[] = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

/** The metric's grid: the seven above plus both endpoints. */
const ANGULAR_T_VALUES: readonly number[] = [0, ...INK_T_VALUES, 1];

interface PrototypeCase {
  readonly name: string;
  readonly from: Shape;
  readonly to: Shape;
  readonly links: readonly ContourLink[];
  /** What the plan calls the pair, e.g. "45°" or "180° + collapse". */
  readonly intent: string;
}

const chevronDown: Shape = iconShape("chevron-down");
const chevronRight: Shape = iconShape("chevron-right");

/**
 * The five cases, with the correspondence each one uses.
 *
 * The chevrons use the swapped table (`{0→1, 1→0}`) because their arms are
 * congruent: that is what makes the pair a rotation instead of a scissor. The
 * table is copied from the icon manifest, except for `chevron-right → left` and
 * `chevron-down → up`, whose target icon is derived here by mirroring — the
 * plan allows exactly that ("up 和 left 由镜像或旋转得到，只用在测试里").
 */
const CASES: readonly PrototypeCase[] = [
  {
    name: "plus -> close",
    intent: "45°",
    from: iconShape("plus"),
    to: iconShape("close"),
    links: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    name: "chevron-down -> up",
    intent: "180°",
    from: chevronDown,
    to: mirrorY(chevronDown),
    links: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    name: "chevron-right -> left",
    intent: "180°",
    from: chevronRight,
    to: mirrorX(chevronRight),
    links: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    name: "lock -> unlock",
    intent: "32° hinge",
    from: iconShape("lock"),
    to: iconShape("unlock"),
    links: [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
      { from: 2, to: 2 },
    ],
  },
  {
    name: "menu -> close",
    intent: "±45° + collapse",
    from: iconShape("menu"),
    to: iconShape("close"),
    links: [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ],
  },
];

type Approach = "linear" | "per-contour" | "shape";

interface ApproachReport {
  /** Ink ratio per t in `INK_T_VALUES`, in order. */
  readonly inkRatio: readonly number[];
  readonly minInkRatio: number;
  readonly maxInkRatio: number;
  /** `true` when every matched pair is monotone and lands within 5° of θ. */
  readonly angularMonotone: boolean;
  readonly maxAngularErrorDegrees: number;
  /** Per-pair measured total turn at t = 1, in degrees. */
  readonly measuredDegrees: readonly number[];
  /** Median milliseconds per frame, path string included. */
  readonly frameMs: number;
}

interface CaseReport {
  readonly name: string;
  readonly intent: string;
  /** Fitted θ per pair, degrees; `null` for a collapse / appear pair. */
  readonly perContourTheta: readonly (number | null)[];
  readonly shapeTheta: number;
  /** Per-pair RMS rigid error, user units; `null` for collapse pairs. */
  readonly rigidError: readonly (number | null)[];
  readonly approaches: Readonly<Record<Approach, ApproachReport>>;
}

function realPairIndices(pairs: readonly PreparedPair[], model: RotationModel): number[] {
  const indices: number[] = [];
  model.rotations.forEach((rotation, index) => {
    if (!rotation.degenerate && index < pairs.length) {
      indices.push(index);
    }
  });
  return indices;
}

function degrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** Every `M` / `L` anchor of a polyline frame, as a flat list of points. */
function pointsOf(path: string): [number, number][] {
  const points: [number, number][] = [];
  for (const contour of parsePathData(path).contours) {
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L") {
        points.push([segment.to[0], segment.to[1]]);
      }
    }
  }
  return points;
}

/**
 * Compares two frames as point sets.
 *
 * The rotation path may permute a ring's start point, so the two strings are
 * not expected to match byte for byte even at `t = 1`; the geometry is. The
 * tolerance absorbs the runtime tier's three decimals.
 */
function expectSamePointSet(
  actual: string,
  expected: string,
  tolerance: number,
  label: string,
): void {
  const left = pointsOf(actual);
  const right = pointsOf(expected);
  expect(left.length, `${label}: point count`).toBe(right.length);
  const remaining = [...right];
  for (const [x, y] of left) {
    let bestIndex = -1;
    let best = Number.POSITIVE_INFINITY;
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index];
      if (candidate === undefined) {
        continue;
      }
      const distance = Math.hypot(candidate[0] - x, candidate[1] - y);
      if (distance < best) {
        best = distance;
        bestIndex = index;
      }
    }
    expect(bestIndex, `${label}: unmatched point`).toBeGreaterThanOrEqual(0);
    expect(best, `${label}: nearest point`).toBeLessThanOrEqual(tolerance);
    remaining.splice(bestIndex, 1);
  }
}

function ringsFor(
  approach: Approach,
  pairs: readonly PreparedPair[],
  models: Readonly<Record<"per-contour" | "shape", RotationModel>>,
  t: number,
): Float64Array[] {
  if (approach === "linear") {
    return linearRings(pairs, t);
  }
  return rotatedRings(pairs, models[approach], t);
}

function measure(
  testCase: PrototypeCase,
  fromArea: number,
  toArea: number,
  approach: Approach,
  pairs: readonly PreparedPair[],
  models: Readonly<Record<"per-contour" | "shape", RotationModel>>,
  pairIndices: readonly number[],
  expectedDegrees: readonly number[],
): ApproachReport {
  const inkRatio: number[] = [];
  for (const t of INK_T_VALUES) {
    const d = framePath(ringsFor(approach, pairs, models, t));
    const midArea = coveredArea(parsePathData(d));
    inkRatio.push(inkRatioOfAreas(fromArea, midArea, toArea, t));
  }

  const frames = ANGULAR_T_VALUES.map((t) => ringsFor(approach, pairs, models, t));
  const angular = angularMonotonicity(
    linearRings(pairs, 0),
    frames,
    ANGULAR_T_VALUES,
    expectedDegrees,
    pairIndices,
  );
  const monotone = angular.every((result) => result.monotone);
  const maxError = angular.reduce((worst, result) => Math.max(worst, result.errorDegrees), 0);

  // Median cost of one frame: build the rings *and* the path string, which is
  // what `MorphPlan.sample(t)` does per call.
  let progress = 0;
  const frameMs = medianCallMs(() => {
    progress = progress >= 1 ? 0 : progress + 0.01;
    framePath(ringsFor(approach, pairs, models, progress));
  }, 400);

  // The linear path must be exactly the engine's current output; using the
  // plane here would silently measure a different pipeline.
  if (approach === "linear") {
    const plan = createMorphPlan(testCase.from, testCase.to, {
      samples: PROTOTYPE_SAMPLES,
      correspondence: testCase.links,
    });
    for (const t of [...INK_T_VALUES, 0, 1]) {
      expect(plan.sample(t), `${testCase.name} linear t=${t}`).toBe(
        framePath(linearRings(pairs, t)),
      );
    }
  }

  return {
    inkRatio,
    minInkRatio: Math.min(...inkRatio),
    maxInkRatio: Math.max(...inkRatio),
    angularMonotone: monotone,
    maxAngularErrorDegrees: maxError,
    measuredDegrees: angular.map((result) => result.measuredDegrees),
    frameMs,
  };
}

describe("B0/B1: rotation interpolation prototype", () => {
  const reports: CaseReport[] = [];

  for (const testCase of CASES) {
    it(`${testCase.name}: measures both candidates (${testCase.intent})`, () => {
      const pairs = prototypePairs(testCase.from, testCase.to, testCase.links);
      const models = {
        "per-contour": buildRotationModel("per-contour", pairs),
        shape: buildRotationModel("shape", pairs),
      };
      const pairIndices = realPairIndices(pairs, models["per-contour"]);
      const expected = models["per-contour"].rotations.map((rotation) =>
        rotation.degenerate ? 0 : degrees(rotation.theta),
      );

      const fromArea = coveredArea(testCase.from);
      const toArea = coveredArea(testCase.to);

      const approaches = {
        linear: measure(testCase, fromArea, toArea, "linear", pairs, models, pairIndices, expected),
        "per-contour": measure(
          testCase,
          fromArea,
          toArea,
          "per-contour",
          pairs,
          models,
          pairIndices,
          expected,
        ),
        shape: measure(testCase, fromArea, toArea, "shape", pairs, models, pairIndices, expected),
      };

      const report: CaseReport = {
        name: testCase.name,
        intent: testCase.intent,
        perContourTheta: models["per-contour"].rotations.map((rotation) =>
          rotation.degenerate ? null : degrees(rotation.theta),
        ),
        shapeTheta: degrees(models.shape.shapeTheta),
        rigidError: models["per-contour"].rotations.map((rotation, index) =>
          rotation.degenerate ? null : (models["per-contour"].rigidErrors[index] ?? 0),
        ),
        approaches,
      };
      reports.push(report);
      process.stdout.write(`[b0] ${JSON.stringify(report)}\n`);

      // The rigid model must keep the endpoints: t = 0 is the source bytes,
      // t = 1 is the target geometry (the rotation-aware alignment may
      // permute the ring, so only the point set is compared there).
      expect(
        framePath(rotatedRings(pairs, models["per-contour"], 0)),
        `${testCase.name} per-contour t=0`,
      ).toBe(framePath(linearRings(pairs, 0)));
      expectSamePointSet(
        framePath(rotatedRings(pairs, models["per-contour"], 1)),
        framePath(linearRings(pairs, 1)),
        2e-3,
        `${testCase.name} per-contour t=1`,
      );

      // The per-contour candidate has to rotate monotonically on every case.
      const perContour = approaches["per-contour"];
      expect(perContour.angularMonotone, `${testCase.name}: per-contour monotone`).toBe(true);
      expect(perContour.maxAngularErrorDegrees).toBeLessThanOrEqual(ANGULAR_TOLERANCE_DEGREES);

      // And it must never be worse than the pooled model on the pair's own rigid
      // fit: the per-pair fit is the least-squares optimum by construction.
      for (let index = 0; index < pairs.length; index += 1) {
        const own = models["per-contour"].rigidErrors[index] ?? 0;
        const pooled = models.shape.rigidErrors[index] ?? 0;
        if (models["per-contour"].rotations[index]?.degenerate === true) {
          continue;
        }
        expect(pooled, `${testCase.name} pair ${index}: pooled fit cannot beat per-pair`)
          .toBeGreaterThanOrEqual(own - 1e-9);
      }

      // Never leave the gate's ink band (ADR-014: 0.80 .. 1.15).
      expect(perContour.minInkRatio, `${testCase.name}: ink floor`).toBeGreaterThanOrEqual(0.8);
      expect(perContour.maxInkRatio, `${testCase.name}: ink ceiling`).toBeLessThanOrEqual(INK_MAX);

      // What rotation is supposed to buy, case by case.
      const linear = approaches.linear;
      if (testCase.name === "plus -> close") {
        // The +10 % bulge the plan measures is gone: the frame never grows.
        expect(perContour.maxInkRatio).toBeLessThanOrEqual(1 + 1e-9);
        expect(perContour.minInkRatio).toBeGreaterThanOrEqual(0.97);
        // Linear interpolation's measured turn misses theta by 6.3 degrees, so
        // the B1 metric rejects it even though the endpoints are exact.
        expect(linear.angularMonotone).toBe(false);
        expect(linear.maxAngularErrorDegrees).toBeGreaterThan(ANGULAR_TOLERANCE_DEGREES);
      }
      if (testCase.name === "lock -> unlock") {
        // A better approximation of constant ink at every frame, and the static
        // body does not move at all.
        for (let index = 0; index < perContour.inkRatio.length; index += 1) {
          const rotated = perContour.inkRatio[index] ?? 0;
          const straight = linear.inkRatio[index] ?? 0;
          expect(Math.abs(rotated - 1), `${testCase.name} t index ${index}`)
            .toBeLessThanOrEqual(Math.abs(straight - 1) + 1e-9);
        }
        expect(linear.angularMonotone).toBe(false);
      }
      if (testCase.name === "menu -> close") {
        // Rotation is not a win for this pair (0.84 against 0.90 at t = 0.5:
        // the rotating bars meet at their ends), so the icon side should keep it
        // on "none". It stays inside the gate band either way.
        expect(perContour.minInkRatio).toBeGreaterThanOrEqual(0.82);
        expect(linear.angularMonotone).toBe(false);
      }
      if (testCase.name.startsWith("chevron")) {
        // Congruent parallel capsules: a half turn and a slide fit equally
        // well, the tie rule takes the slide, so the option is a no-op here.
        const theta = Math.abs(degrees(models["per-contour"].rotations[0]?.theta ?? 0));
        expect(theta).toBeLessThan(1);
        // Below the 20-degree threshold the engine keeps the linear frame, so
        // this pair's rendered output is unchanged; the prototype model still
        // applies the 0.77-degree fit, which is why its ink drifts by ~0.003
        // from the linear numbers and not by zero.
      }
    });
  }

  it("keeps static contours static: the pooled model cannot", () => {
    const pairs = prototypePairs(CASES[3]!.from, CASES[3]!.to, CASES[3]!.links);
    const perContour = buildRotationModel("per-contour", pairs);
    const shape = buildRotationModel("shape", pairs);

    const base = linearRings(pairs, 0);
    const travelOfPair = (rings: readonly Float64Array[], pair: number): number =>
      maxPointTravel([base[pair] ?? new Float64Array(0)], [rings[pair] ?? new Float64Array(0)]);

    // Body and body hole are identical at both ends: the per-contour fit gives
    // θ = 0 and the pair never moves. The pooled model shares the shackle's
    // angle with the body, so the body swings.
    for (const pair of [0, 1]) {
      expect(travelOfPair(rotatedRings(pairs, perContour, 0.5), pair)).toBe(0);
      expect(travelOfPair(rotatedRings(pairs, shape, 0.5), pair)).toBeGreaterThan(0);
    }
  });

  it("prints the measured table", () => {
    expect(reports).toHaveLength(CASES.length);
  });
});

describe("B0: a genuine half turn", () => {
  it("detects it, canonicalises the direction and stays monotone", () => {
    // A triangle is not centrally symmetric, so unlike the chevron pair the
    // 180-degree fit is the only exact one and the branch is not ambiguous.
    const source = iconShape("play");
    const target = rotateShape(source, 180);
    const pairs = prototypePairs(source, target, [{ from: 0, to: 0 }]);
    const model = buildRotationModel("per-contour", pairs);
    const theta = model.rotations[0]?.theta ?? 0;

    // The raw atan2 sign at a half turn is rounding noise; the rule snaps it.
    expect(theta).toBe(Math.PI);

    const tValues = [0, 0.25, 0.5, 0.75, 1];
    const frames = tValues.map((t) => rotatedRings(pairs, model, t));
    const result = angularMonotonicity(linearRings(pairs, 0), frames, tValues, [180], [0]);
    expect(result[0]?.monotone).toBe(true);
    expect(Math.abs(result[0]?.measuredDegrees ?? 0)).toBeCloseTo(180, 6);

    // Same input, same angle: the rule has to be a function of the geometry.
    const again = buildRotationModel("per-contour", prototypePairs(source, target, [{ from: 0, to: 0 }]));
    expect(again.rotations[0]?.theta).toBe(theta);
  });
});

describe("B0: rotation threshold sweep", () => {
  it("measures how far linear interpolation drifts at each angle", () => {
    const source = iconShape("chevron-down");
    const links: readonly ContourLink[] = [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
    ];
    const angles: readonly number[] = [5, 10, 15, 20, 25, 30, 45, 60, 90, 135, 180];
    const rows: { angle: number; linear: number; rigid: number; difference: number; fitted: number[]; offsets: number[] }[] = [];

    for (const angle of angles) {
      const pairs = prototypePairs(source, rotateShape(source, angle), links);
      const model = buildRotationModel("per-contour", pairs);
      const fromArea = coveredArea(source);
      const toArea = coveredArea(rotateShape(source, angle));
      const linear = inkRatioOfAreas(
        fromArea,
        coveredArea(parsePathData(framePath(linearRings(pairs, 0.5)))),
        toArea,
        0.5,
      );
      const rigid = inkRatioOfAreas(
        fromArea,
        coveredArea(parsePathData(framePath(rotatedRings(pairs, model, 0.5)))),
        toArea,
        0.5,
      );
      rows.push({
        angle,
        linear,
        rigid,
        difference: Math.abs(linear - rigid),
        fitted: model.rotations.map((rotation) => degrees(rotation.theta)),
        offsets: [...model.offsets],
      });
    }

    process.stdout.write(`[b0-sweep] ${JSON.stringify(rows)}\n`);

    // Threshold evidence. Below 15 degrees the mid frame stays within 1 % of
    // the rigid result, so rotating there would only cost time; at 20 it has
    // already crossed 3 %, and by 45 it is the 11 % bulge the plan measured.
    for (const row of rows) {
      if (row.angle <= 15) {
        expect(row.difference, `theta=${row.angle} mid-frame difference`)
          .toBeLessThanOrEqual(0.01);
      }
      if (row.angle === 20) {
        expect(row.difference, "theta=20: the 1 % line is already behind us")
          .toBeGreaterThan(0.02);
      }
      if (row.angle >= 45 && row.angle <= 135) {
        expect(row.difference, `theta=${row.angle} mid-frame difference`)
          .toBeGreaterThan(0.05);
      }
    }

    // The angle comes back out of the geometry. 135 is the one exception: 135
    // and -45 are the same rigid map for a capsule, and the minimal-motion tie
    // rule takes -45.
    for (const angle of [5, 10, 15, 20, 30, 45, 60, 90]) {
      const pairs = prototypePairs(source, rotateShape(source, angle), links);
      const model = buildRotationModel("per-contour", pairs);
      const theta = degrees(model.rotations[0]?.theta ?? 0);
      expect(Math.abs(Math.abs(theta) - angle), `recovered theta for ${angle}`).toBeLessThan(1e-9);
    }
    {
      const pairs = prototypePairs(source, rotateShape(source, 135), links);
      const model = buildRotationModel("per-contour", pairs);
      expect(degrees(model.rotations[0]?.theta ?? 0)).toBeCloseTo(-45, 9);
    }

    // 180 is degenerate for a capsule: a half turn about its own centre is the
    // same point set, so a slide explains the pair exactly and the tie rule
    // keeps the linear motion. That is the same finding as the chevron probe,
    // and it is why a half turn has to be declared, not inferred (ADR-016).
    {
      const pairs = prototypePairs(source, rotateShape(source, 180), links);
      const model = buildRotationModel("per-contour", pairs);
      for (const rotation of model.rotations) {
        expect(Math.abs(degrees(rotation.theta))).toBeLessThan(1);
      }
    }
  });
});
