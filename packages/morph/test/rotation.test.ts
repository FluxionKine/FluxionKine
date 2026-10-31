/// <reference types="node" />
/**
 * Rotation interpolation (ADR-016).
 *
 * The rotation path has to earn its place twice: it must not disturb the
 * plans that do not ask for it, and where it does apply it must actually turn
 * the contour instead of sliding it. So the tests are split the same way.
 *
 * - **Inertness.** Omitting the option, passing `"none"`, and using a `Shape`
 *   (which the plan cache never stores, so a separate plan is really built)
 *   must produce byte-identical strings, on the fixture corpus and on a pair
 *   whose fitted angle is below the threshold.
 * - **Behaviour.** On the five measured cases the plan's frames must stay
 *   finite and parsable, keep one contour per link, reproduce both endpoints,
 *   pass `angularMonotonicity`, and keep `inkRatio` inside the gate band. The
 *   angles the frames are judged against come from the B0 prototype, so this is
 *   a cross-check between two independent implementations rather than a
 *   restatement of one of them.
 * - **Composition.** The vanish / appear contours of a correspondence table
 *   never rotate: their frame is identical to the straight-line plan's.
 * - **Plumbing.** Cache identity, the `RangeError` for a bad mode, and the
 *   half-turn canonicalisation.
 */

import { parsePathData } from "@fluxionkine/geometry";
import type { Shape } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import { clearMorphPlanCache, createMorphPlan, morphPlanCacheSize } from "../src/index";
import type { ContourLink, MorphOptions, MorphRotation, MorphSampling } from "../src/index";
import { ROTATION_THRESHOLD } from "../src/rotation";
import { ALL_MORPH_FIXTURES } from "./fixtures";
import {
  ANGULAR_TOLERANCE_DEGREES,
  angularMonotonicity,
  buildRotationModel,
  coveredArea,
  iconPathData,
  iconShape,
  inkRatioOfAreas,
  mirrorX,
  mirrorY,
  prototypePairs,
  rotateShape,
} from "./rotation-support";
import type { Point } from "@fluxionkine/geometry";

const SAMPLES = 64;

/** The four modes the quality gate measures. */
const MODES: readonly MorphOptions[] = [
  { samples: SAMPLES, sampling: "fixed", output: "polyline" },
  { samples: SAMPLES, sampling: "fixed", output: "bezier" },
  { samples: SAMPLES, sampling: "adaptive", output: "polyline" },
  { samples: SAMPLES, sampling: "adaptive", output: "bezier" },
];

const T_VALUES: readonly number[] = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

interface TurnCase {
  readonly name: string;
  readonly from: Shape;
  readonly to: Shape;
  readonly links: readonly ContourLink[];
}

const chevronDown = iconShape("chevron-down");
const chevronRight = iconShape("chevron-right");

const TURN_CASES: readonly TurnCase[] = [
  {
    name: "plus -> close",
    from: iconShape("plus"),
    to: iconShape("close"),
    links: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    name: "chevron-down -> up",
    from: chevronDown,
    to: mirrorY(chevronDown),
    links: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    name: "chevron-right -> left",
    from: chevronRight,
    to: mirrorX(chevronRight),
    links: [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ],
  },
  {
    name: "lock -> unlock",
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
    from: iconShape("menu"),
    to: iconShape("close"),
    links: [
      { from: 0, to: 0 },
      { from: 1, to: null },
      { from: 2, to: 1 },
    ],
  },
];

/**
 * The angle the B0 prototype fits for each pair, in degrees, plus which pairs
 * actually turn.
 *
 * Derived at test time from the prototype implementation instead of being
 * hardcoded: the icon geometry belongs to the icon line and may change (the
 * corpus grew from 24 to 66 icons while this ADR was written), and the point
 * of the comparison is that the *engine* and the *prototype* agree, not that a
 * particular icon keeps a particular length.
 */
function prototypeAngles(testCase: TurnCase): {
  readonly degrees: number[];
  readonly realPairs: number[];
  readonly turning: boolean[];
} {
  const model = buildRotationModel(
    "per-contour",
    prototypePairs(testCase.from, testCase.to, testCase.links),
  );
  return {
    degrees: model.rotations.map((rotation) => (rotation.theta * 180) / Math.PI),
    realPairs: model.rotations.flatMap((rotation, index) =>
      rotation.degenerate ? [] : [index],
    ),
    turning: model.rotations.map(
      (rotation) => !rotation.degenerate && Math.abs(rotation.theta) >= ROTATION_THRESHOLD,
    ),
  };
}

/** Every point of every contour, as `M` / `L` / `C` endpoints. */
function contourPoints(d: string): Point[][] {
  return parsePathData(d).contours.map((contour) => {
    const points: Point[] = [];
    for (const segment of contour.segments) {
      if (segment.type === "M" || segment.type === "L" || segment.type === "C") {
        points.push(segment.to);
      }
    }
    return points;
  });
}

/** Parses the plan's frame into rings the angle metric can read. */
function planRings(plan: { sample: (t: number) => string }, t: number): Float64Array[] {
  return contourPoints(plan.sample(t)).map((points) => {
    const ring = new Float64Array(points.length * 2);
    points.forEach(([x, y], index) => {
      ring[index * 2] = x;
      ring[index * 2 + 1] = y;
    });
    return ring;
  });
}

/** Greedy point-set comparison, tolerant of a permuted ring start. */
function expectSamePointSet(actual: readonly Point[], expected: readonly Point[]): void {
  expect(actual.length).toBe(expected.length);
  const remaining = [...expected];
  for (const [x, y] of actual) {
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
    expect(bestIndex).toBeGreaterThanOrEqual(0);
    expect(best).toBeLessThanOrEqual(2e-3);
    remaining.splice(bestIndex, 1);
  }
}

describe("rotation: default path is untouched", () => {
  it("omitting the option and passing \"none\" are byte-identical on the corpus", () => {
    for (const fixture of ALL_MORPH_FIXTURES) {
      const from = parsePathData(fixture.from);
      const to = parsePathData(fixture.to);
      for (const mode of MODES) {
        // Shape inputs are never cached, so both plans are really built.
        const omitted = createMorphPlan(from, to, mode);
        const none = createMorphPlan(from, to, { ...mode, rotation: "none" });
        for (const t of [...T_VALUES, 0, 1, -0.1, 1.1]) {
          expect(none.sample(t), `${fixture.name} ${String(mode.sampling)}/${String(mode.output)} t=${t}`)
            .toBe(omitted.sample(t));
        }
      }
    }
  });

  it("leaves a below-threshold pair byte-identical even with \"auto\"", () => {
    const testCase = TURN_CASES[1];
    if (testCase === undefined) {
      throw new Error("missing case");
    }
    // 0.77 degrees is far below the 20-degree threshold, so the pair must take
    // the same plan as before, not merely a visually similar one.
    const none = createMorphPlan(testCase.from, testCase.to, {
      samples: SAMPLES,
      correspondence: testCase.links,
      rotation: "none",
    });
    const auto = createMorphPlan(testCase.from, testCase.to, {
      samples: SAMPLES,
      correspondence: testCase.links,
      rotation: "auto",
    });
    for (const t of [...T_VALUES, 0, 1]) {
      expect(auto.sample(t), `below-threshold t=${t}`).toBe(none.sample(t));
    }
  });

  it("also leaves the automatic matcher byte-identical", () => {
    const from = parsePathData(ALL_MORPH_FIXTURES[2]?.from ?? "");
    const to = parsePathData(ALL_MORPH_FIXTURES[2]?.to ?? "");
    const omitted = createMorphPlan(from, to, { samples: 48 });
    const auto = createMorphPlan(from, to, { samples: 48, rotation: "auto" });
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(auto.sample(t), `automatic t=${t}`).toBe(omitted.sample(t));
    }
  });
});

describe("rotation: auto turns the five measured cases", () => {
  for (const testCase of TURN_CASES) {
    it(`${testCase.name}: finite, one contour per link, endpoints exact`, () => {
      for (const mode of MODES) {
        const plan = createMorphPlan(testCase.from, testCase.to, {
          ...mode,
          correspondence: testCase.links,
          rotation: "auto",
        });
        for (const t of [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1]) {
          const d = plan.sample(t);
          expect(d, `t=${t}`).not.toMatch(/NaN|Infinity/);
          const shape = parsePathData(d);
          expect(shape.contours.length, `t=${t}: contour count`).toBe(testCase.links.length);
          expect(shape.contours.every((contour) => contour.closed), `t=${t}: closed`).toBe(true);
        }
      }

      const plan = createMorphPlan(testCase.from, testCase.to, {
        samples: SAMPLES,
        correspondence: testCase.links,
        rotation: "auto",
      });
      const fromRings = contourPoints(plan.sample(0));
      fromRings.forEach((points, index) => {
        const reference = contourPoints(
          createMorphPlan(testCase.from, testCase.to, {
            samples: SAMPLES,
            correspondence: testCase.links,
          }).sample(0),
        )[index];
        if (reference === undefined) {
          throw new Error("missing contour");
        }
        // t = 0 is the source ring, whatever the alignment does to the target.
        expectSamePointSet(points, reference);
      });
      const toRings = contourPoints(plan.sample(1));
      const linearTo = contourPoints(
        createMorphPlan(testCase.from, testCase.to, {
          samples: SAMPLES,
          correspondence: testCase.links,
        }).sample(1),
      );
      toRings.forEach((points, index) => {
        const reference = linearTo[index];
        if (reference === undefined) {
          throw new Error("missing contour");
        }
        expectSamePointSet(points, reference);
      });
    });

    it(`${testCase.name}: the turn is monotone and lands on the fitted angle`, () => {
      const plan = createMorphPlan(testCase.from, testCase.to, {
        samples: SAMPLES,
        correspondence: testCase.links,
        rotation: "auto",
      });
      const tValues = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
      const frames = tValues.map((t) => planRings(plan, t));
      // A vanish / appear link has no axis to measure: skip its point ring.
      const reference = prototypeAngles(testCase);
      const results = angularMonotonicity(
        planRings(plan, 0),
        frames,
        tValues,
        reference.degrees,
        reference.realPairs,
      );
      for (const result of results) {
        expect(result.monotone, `${testCase.name} pair ${result.pair}`).toBe(true);
        expect(Math.abs(result.errorDegrees)).toBeLessThanOrEqual(ANGULAR_TOLERANCE_DEGREES);
      }
    });

    it(`${testCase.name}: inkRatio stays inside the gate band`, () => {
      const fromArea = coveredArea(testCase.from);
      const toArea = coveredArea(testCase.to);
      const plan = createMorphPlan(testCase.from, testCase.to, {
        samples: SAMPLES,
        correspondence: testCase.links,
        rotation: "auto",
      });
      for (const t of T_VALUES) {
        const midArea = coveredArea(parsePathData(plan.sample(t)));
        const ratio = inkRatioOfAreas(fromArea, midArea, toArea, t);
        expect(ratio, `t=${t}`).toBeGreaterThanOrEqual(0.8);
        expect(ratio, `t=${t}`).toBeLessThanOrEqual(1.15);
      }
    });

    it(`${testCase.name}: turns exactly the pairs the fit says should turn`, () => {
      const reference = prototypeAngles(testCase);
      const none = createMorphPlan(testCase.from, testCase.to, {
        samples: SAMPLES,
        correspondence: testCase.links,
      });
      const auto = createMorphPlan(testCase.from, testCase.to, {
        samples: SAMPLES,
        correspondence: testCase.links,
        rotation: "auto",
      });
      const same = auto.sample(0.5) === none.sample(0.5);
      // The engine's threshold decision must agree with the fit: a pair list
      // with at least one turning pair changes the frame, a list without one
      // leaves it byte-identical.
      expect(same, `${testCase.name}: same frame`).toBe(!reference.turning.some(Boolean));
    });
  }
});

describe("rotation: composition with correspondence", () => {
  it("never rotates a disappearing or appearing contour", () => {
    const testCase = TURN_CASES[4];
    if (testCase === undefined) {
      throw new Error("missing case");
    }
    const options: MorphOptions = { samples: SAMPLES, correspondence: testCase.links };
    const none = createMorphPlan(testCase.from, testCase.to, options);
    const auto = createMorphPlan(testCase.from, testCase.to, { ...options, rotation: "auto" });
    for (const t of [0.125, 0.25, 0.5, 0.75, 0.875]) {
      const straight = contourPoints(none.sample(t));
      const turned = contourPoints(auto.sample(t));
      // Link 1 is the vanish: index 1 in table order in both plans.
      expect(turned[1], `vanish contour at t=${t}`).toEqual(straight[1]);
    }
  });

  it("rotates the matched contours of the same table", () => {
    const testCase = TURN_CASES[4];
    if (testCase === undefined) {
      throw new Error("missing case");
    }
    const none = createMorphPlan(testCase.from, testCase.to, {
      samples: SAMPLES,
      correspondence: testCase.links,
    });
    const auto = createMorphPlan(testCase.from, testCase.to, {
      samples: SAMPLES,
      correspondence: testCase.links,
      rotation: "auto",
    });
    expect(auto.sample(0.5)).not.toBe(none.sample(0.5));
  });
});

describe("rotation: half turn and options plumbing", () => {
  it("detects a genuine half turn and keeps the direction deterministic", () => {
    const source = iconShape("play");
    const target = rotateShape(source, 180);
    const links: readonly ContourLink[] = [{ from: 0, to: 0 }];
    const plan = createMorphPlan(source, target, {
      samples: SAMPLES,
      correspondence: links,
      rotation: "auto",
    });
    const tValues = [0, 0.25, 0.5, 0.75, 1];
    const rings = tValues.map((t) => planRings(plan, t));
    const results = angularMonotonicity(rings[0] ?? [], rings, tValues, [180], [0]);
    expect(results[0]?.monotone).toBe(true);
    expect(Math.abs(results[0]?.measuredDegrees ?? 0)).toBeCloseTo(180, 3);

    const again = createMorphPlan(source, target, {
      samples: SAMPLES,
      correspondence: links,
      rotation: "auto",
    });
    expect(again.sample(0.5)).toBe(plan.sample(0.5));
  });

  it("defaults to \"none\" and shares one cache entry with it", () => {
    clearMorphPlanCache();
    // String inputs are the ones the 64-entry LRU stores (Shape inputs are not
    // cached, which is why the inertness tests above use them).
    const fromData = iconPathData("plus");
    const toData = iconPathData("close");
    const links: readonly ContourLink[] = [
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ];
    const options: MorphOptions = { samples: SAMPLES, correspondence: links };
    const first = createMorphPlan(fromData, toData, options);
    const none = createMorphPlan(fromData, toData, { ...options, rotation: "none" });
    expect(none).toBe(first);
    expect(morphPlanCacheSize()).toBe(1);

    const auto = createMorphPlan(fromData, toData, { ...options, rotation: "auto" });
    expect(auto).not.toBe(first);
    expect(morphPlanCacheSize()).toBe(2);
    expect(auto.sample(0.5)).not.toBe(first.sample(0.5));
  });

  it("rejects an unknown rotation mode", () => {
    const fixture = ALL_MORPH_FIXTURES[0];
    if (fixture === undefined) {
      throw new Error("missing fixture");
    }
    expect(() =>
      createMorphPlan(fixture.from, fixture.to, { rotation: "spin" as MorphRotation }),
    ).toThrow(RangeError);
    expect(() =>
      createMorphPlan(fixture.from, fixture.to, { rotation: "spin" as MorphRotation }),
    ).toThrow(/rotation must be "none" or "auto"/);
  });

  it("keeps every mode combination valid", () => {
    const testCase = TURN_CASES[3];
    if (testCase === undefined) {
      throw new Error("missing case");
    }
    for (const sampling of ["fixed", "adaptive"] as const satisfies MorphSampling[]) {
      for (const output of ["polyline", "bezier"] as const) {
        const plan = createMorphPlan(testCase.from, testCase.to, {
          samples: 32,
          sampling,
          output,
          correspondence: testCase.links,
          rotation: "auto",
        });
        const d = plan.sample(0.4);
        expect(d, `${sampling}/${output}`).not.toMatch(/NaN|Infinity/);
        expect(parsePathData(d).contours.length).toBe(testCase.links.length);
      }
    }
  });
});
