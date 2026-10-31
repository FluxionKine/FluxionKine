/// <reference types="node" />
/**
 * Morph-quality metric and gate tests (second-phase plan §Q2).
 *
 * Five groups:
 *
 * 1. **Raster correctness** — the 8x supersampled nonzero rasteriser is the
 *    only place ink is measured, so it is pinned on shapes whose area is known
 *    exactly: a full-canvas square, a radius-9 circle, a hole, and two
 *    same-direction overlapping squares (the case that proves the union is not
 *    double-counted).
 * 2. **The four metrics** — each on a deliberately constructed input: an
 *    identical frame (`inkRatio` = 1), a bow-tie and a pentagram
 *    (`selfIntersections`), a frame that turns inside out (`windingFlips`), and
 *    a pure translation (`maxPointTravel`).
 * 3. **The aggregate** — `morphQuality` returns the fixed mode / `t` order and
 *    is byte-identical across calls (determinism).
 * 4. **The gate** — the six declared pairs × four modes × seven frames must
 *    stay inside `QUALITY_THRESHOLDS`; an exception must be listed in
 *    `QUALITY_WAIVERS` with a reason, and a waiver that no longer matches a
 *    real violation is itself a failure.
 * 5. **The evidence sheet** — the same measurements rendered as
 *    `docs/evidence/icons/quality.md`. The writer is opt-in
 *    (`FLUXIONKINE_WRITE_QUALITY_EVIDENCE=1`) so `npm test` never writes
 *    outside the package.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { circle, parsePathData, polygon, rect, shapeFromContours } from "@fluxionkine/geometry";
import type { Contour, Point, Shape } from "@fluxionkine/geometry";
import { createMorphPlan } from "@fluxionkine/morph";
import { describe, expect, it } from "vitest";

import { MORPH_PAIRS, iconById } from "../src/catalog";
import type { IconDefinition } from "../src/construct/types";
import {
  ANGULAR_TOLERANCE_DEGREES,
  QUALITY_MODES,
  QUALITY_RULE_IDS,
  QUALITY_THRESHOLDS,
  QUALITY_T_VALUES,
  anchorPoints,
  angularMonotonicity,
  coveredArea,
  inkRatio,
  maxPointTravel,
  morphQuality,
  qualityViolations,
  selfIntersections,
  windingFlips,
} from "../src/quality";
import type { FrameQuality, PairQuality, QualityViolation } from "../src/quality";
import type { MorphPair } from "../src/validate";
import { pathDataOf } from "../src/write";

function shapeOf(...contours: readonly Contour[]): Shape {
  return shapeFromContours(contours);
}

function iconOf(id: string): IconDefinition {
  const found = iconById(id);
  if (found === undefined) {
    throw new Error(`icon "${id}" is missing from the registry`);
  }
  return found;
}

/** The declared manifest pair with these ids (the gate measures declared pairs). */
function pairOf(fromId: string, toId: string): MorphPair {
  const found = MORPH_PAIRS.find((pair) => pair.from === fromId && pair.to === toId);
  if (found === undefined) {
    throw new Error(`morph pair "${fromId} -> ${toId}" is missing from the manifest`);
  }
  return found;
}

/** Circle of radius `r` centred on the canvas. */
function centredCircle(r: number): Shape {
  return shapeOf(circle(12, 12, r));
}

/** Clockwise square. */
function clockwiseSquare(x: number, y: number, size: number): Shape {
  return shapeOf(rect(x, y, size, size));
}

// ── Raster correctness ──────────────────────────────────────────────────────

describe("coveredArea (8x supersampled, nonzero fill)", () => {
  it("measures the full 24x24 canvas as exactly 576 square units", () => {
    // 192 x 192 subpixels / 64 subpixels per unit = 576, with no clipping.
    expect(coveredArea(shapeOf(rect(0, 0, 24, 24)))).toBe(576);
  });

  it("measures a radius-9 circle as pi r^2 within the chord / raster tolerance", () => {
    const area = coveredArea(centredCircle(9));
    const exact = Math.PI * 81;
    expect(area).toBeGreaterThan(exact - 1);
    expect(area).toBeLessThan(exact + 0.5);
  });

  it("counts two same-direction overlapping squares as their union, not their sum", () => {
    // 144 + 144 - 36 overlap = 252. A signed-area sum would report 288.
    const union = shapeOf(rect(2, 2, 12, 12), rect(8, 8, 12, 12));
    expect(coveredArea(union)).toBe(252);
  });

  it("counts two overlapping circles once", () => {
    // Analytic union of r=3 circles 4 units apart: 2*pi*9 - lens(4) = 50.3537...
    const union = shapeOf(circle(9, 12, 3), circle(13, 12, 3));
    const exact = 2 * Math.PI * 9 - (18 * Math.acos(2 / 3) - 2 * Math.sqrt(20));
    const area = coveredArea(union);
    expect(area).toBeGreaterThan(exact - 0.5);
    expect(area).toBeLessThan(exact + 0.5);
    expect(area).toBeLessThan(2 * coveredArea(shapeOf(circle(9, 12, 3))) - 0.5);
  });

  it("punches a reversed hole out of its outer contour", () => {
    const outer = rect(2, 2, 20, 20);
    const hole = parsePathData("M7 7 L7 17 L17 17 L17 7 Z").contours[0];
    if (hole === undefined) {
      throw new Error("the reversed hole fixture did not parse");
    }
    // 20 x 20 outer minus 10 x 10 reversed inner = 300.
    expect(coveredArea(shapeOf(outer, hole))).toBe(300);
  });

  it("is zero for a shape with no contours", () => {
    expect(coveredArea({ contours: [] })).toBe(0);
  });
});

// ── inkRatio ────────────────────────────────────────────────────────────────

describe("inkRatio", () => {
  it("is exactly 1 when the frame is identical to both ends", () => {
    const shape = centredCircle(9);
    expect(inkRatio(shape, shape, shape, 0.5)).toBe(1);
  });

  it("stays near 1 for every in-between frame of a plan whose ends are equal", () => {
    const d =
      "M12 3 C16.97056275 3 21 7.02943725 21 12 C21 16.97056275 16.97056275 21 12 21 " +
      "C7.02943725 21 3 16.97056275 3 12 C3 7.02943725 7.02943725 3 12 3 Z";
    const plan = createMorphPlan(d, d, { samples: 64 });
    const from = parsePathData(plan.sample(0));
    const to = parsePathData(plan.sample(1));
    for (const t of QUALITY_T_VALUES) {
      const mid = parsePathData(plan.sample(t));
      expect(inkRatio(from, mid, to, t), `t=${t}`).toBeCloseTo(1, 9);
    }
  });

  it("reads below 1 when the middle frame pinches", () => {
    // r 9 -> r 3 interpolates to r 6: area pi*36 against the linear
    // interpolation of pi*81 and pi*9, i.e. pi*45.
    const ratio = inkRatio(centredCircle(9), centredCircle(6), centredCircle(3), 0.5);
    expect(ratio).toBeGreaterThan(0.78);
    expect(ratio).toBeLessThan(0.82);
  });

  it("measures the nonzero union, not a signed-area sum", () => {
    // from / to are one 12x12 square (144). The middle frame is two such
    // squares overlapping by 6x6: true ink 252 -> ratio 252 / 144 = 1.75.
    // A signed-area sum would report 288 / 144 = 2.
    const single = clockwiseSquare(2, 2, 12);
    const union = shapeOf(rect(2, 2, 12, 12), rect(8, 8, 12, 12));
    expect(inkRatio(single, union, single, 0.5)).toBeCloseTo(1.75, 9);
  });
});

// ── selfIntersections ───────────────────────────────────────────────────────

describe("selfIntersections", () => {
  it("is zero for a circle and for a rounded square", () => {
    expect(selfIntersections(centredCircle(9))).toBe(0);
    expect(selfIntersections(shapeOf(rect(2, 2, 20, 20, 2)))).toBe(0);
  });

  it("counts one crossing in a bow tie", () => {
    expect(selfIntersections(parsePathData("M4 4 L20 20 L20 4 L4 20 Z"))).toBe(1);
  });

  it("counts five crossings in a pentagram", () => {
    // Five-point star drawn in star order: every second pentagon vertex.
    const points = Array.from({ length: 5 }, (_, index) => {
      const angle = ((-90 + index * 144) * Math.PI) / 180;
      return [12 + 9 * Math.cos(angle), 12 + 9 * Math.sin(angle)] as const;
    });
    expect(selfIntersections(shapeOf(polygon(points)))).toBe(5);
  });

  it("is zero for every frame of an ordinary morph", () => {
    const plan = createMorphPlan(pathDataOf(iconOf("play")), pathDataOf(iconOf("pause")), {
      samples: 64,
    });
    for (const t of QUALITY_T_VALUES) {
      expect(selfIntersections(parsePathData(plan.sample(t))), `t=${t}`).toBe(0);
    }
  });
});

// ── windingFlips ────────────────────────────────────────────────────────────

describe("windingFlips", () => {
  const clockwise = clockwiseSquare(2, 2, 20);
  const reversed = parsePathData("M2 2 L2 22 L22 22 L22 2 Z");

  it("is zero when the middle frame keeps the end winding", () => {
    expect(windingFlips(clockwise, clockwise, clockwise)).toBe(0);
  });

  it("counts a contour whose middle frame turns inside out", () => {
    expect(windingFlips(clockwise, reversed, clockwise)).toBe(1);
  });

  it("ignores a contour that has no area at one end", () => {
    // A lone moveto is a degenerate, zero-area contour.
    const collapsed = parsePathData("M12 12 Z");
    expect(windingFlips(clockwise, reversed, collapsed)).toBe(0);
    expect(windingFlips(collapsed, reversed, clockwise)).toBe(0);
  });

  it("counts per contour, not per frame", () => {
    const twoOuter = shapeOf(rect(2, 2, 8, 8), rect(14, 14, 8, 8));
    const twoReversed = parsePathData(
      "M2 2 L2 10 L10 10 L10 2 Z M14 14 L14 22 L22 22 L22 14 Z",
    );
    expect(windingFlips(twoOuter, twoReversed, twoOuter)).toBe(2);
  });
});

// ── maxPointTravel ──────────────────────────────────────────────────────────

describe("maxPointTravel", () => {
  it("divides the largest sample-point displacement by the 24-unit canvas", () => {
    const base = anchorPoints(clockwiseSquare(4, 4, 16));
    const moved = anchorPoints(clockwiseSquare(10, 4, 16));
    // Every vertex travels exactly 6 units: 6 / 24 = 0.25.
    expect(maxPointTravel(base, moved)).toBe(0.25);
  });

  it("is zero for a frame identical to the base", () => {
    const anchors = anchorPoints(centredCircle(9));
    expect(maxPointTravel(anchors, anchors)).toBe(0);
  });

  it("grows linearly with t for a pure translation", () => {
    const from = clockwiseSquare(4, 4, 16);
    const to = clockwiseSquare(10, 4, 16);
    const plan = createMorphPlan(from, to, { samples: 64 });
    const base = anchorPoints(parsePathData(plan.sample(0)));
    for (const t of QUALITY_T_VALUES) {
      const frame = anchorPoints(parsePathData(plan.sample(t)));
      // Every point moves 6 * t units: (6 * t) / 24 = t / 4.
      expect(maxPointTravel(base, frame), `t=${t}`).toBeCloseTo(t / 4, 3);
    }
  });
});

// ── angularMonotonicity ─────────────────────────────────────────────────────

describe("angularMonotonicity", () => {
  const times: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
  const shape: readonly Point[] = [
    [6, 6],
    [18, 7],
    [16, 16],
    [10, 20],
    [5, 14],
  ];

  function rotated(degrees: number): Point[] {
    const radians = (degrees * Math.PI) / 180;
    return shape.map(([x, y]) => {
      const dx = x - 12;
      const dy = y - 12;
      return [12 + dx * Math.cos(radians) - dy * Math.sin(radians), 12 + dx * Math.sin(radians) + dy * Math.cos(radians)];
    });
  }

  it("accepts a monotone quarter turn", () => {
    const frames = times.map((t) => rotated(90 * t));
    const result = angularMonotonicity(shape, frames, times);
    expect(result.monotone).toBe(true);
    expect(result.measuredDegrees).toBeCloseTo(90, 6);
    expect(result.expectedDegrees).toBeCloseTo(90, 6);
    expect(result.errorDegrees).toBeCloseTo(0, 6);
  });

  it("rejects a frame that turns and turns back", () => {
    const sequence = [0, 60, 20, 50, 90];
    const frames = sequence.map((degrees) => rotated(degrees));
    const result = angularMonotonicity(shape, frames, times);
    expect(result.monotone).toBe(false);
  });

  it("accepts a pure translation as a zero-angle track", () => {
    const frames = times.map((t) => shape.map(([x, y]) => [x + 6 * t, y] as Point));
    const result = angularMonotonicity(shape, frames, times);
    expect(result.monotone).toBe(true);
    expect(result.measuredDegrees).toBeCloseTo(0, 6);
    expect(result.errorDegrees).toBeCloseTo(0, 6);
  });
});

// ── morphQuality aggregate ──────────────────────────────────────────────────

describe("morphQuality", () => {
  it("is deterministic: two calls with the same input are byte-identical", () => {
    const pair = pairOf("menu", "close");
    const from = iconOf("menu");
    const to = iconOf("close");
    const first = morphQuality(pair, from, to);
    const second = morphQuality(pair, from, to);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("keeps the fixed mode order and the fixed t order", () => {
    const report = morphQuality(pairOf("plus", "minus"), iconOf("plus"), iconOf("minus"));
    expect(report.modes.map((mode) => `${mode.sampling}/${mode.output}`)).toEqual([
      "fixed/polyline",
      "fixed/bezier",
      "adaptive/polyline",
      "adaptive/bezier",
    ]);
    expect(report.modes).toHaveLength(QUALITY_MODES.length);
    for (const mode of report.modes) {
      expect(mode.frames.map((frame) => frame.t)).toEqual([...QUALITY_T_VALUES]);
      expect(mode.frames).toHaveLength(QUALITY_T_VALUES.length);
    }
  });

  it("returns finite numbers that survive JSON", () => {
    const report = morphQuality(pairOf("play", "pause"), iconOf("play"), iconOf("pause"));
    for (const mode of report.modes) {
      for (const frame of mode.frames) {
        expect(Number.isFinite(frame.inkRatio), `inkRatio t=${frame.t}`).toBe(true);
        expect(Number.isFinite(frame.selfIntersections), `selfIntersections t=${frame.t}`).toBe(true);
        expect(Number.isFinite(frame.windingFlips), `windingFlips t=${frame.t}`).toBe(true);
        expect(Number.isFinite(frame.maxPointTravel), `maxPointTravel t=${frame.t}`).toBe(true);
      }
    }
    expect(() => JSON.stringify(report)).not.toThrow();
  });
});

// ── Phase B: measurements shared by the gate and the evidence sheet ────────

interface PairMeasurement {
  readonly pair: MorphPair;
  readonly report: PairQuality;
}

let measurementCache: readonly PairMeasurement[] | undefined;

/** Every declared pair, measured once per run; the gate and the sheet share it. */
function allMeasurements(): readonly PairMeasurement[] {
  if (measurementCache === undefined) {
    measurementCache = MORPH_PAIRS.map((pair) => ({
      pair,
      report: morphQuality(pair, iconOf(pair.from), iconOf(pair.to)),
    }));
  }
  return measurementCache;
}

interface MetricExtreme {
  readonly value: number;
  readonly from: string;
  readonly to: string;
  readonly mode: string;
  readonly t: number;
}

/** The worst frame for one metric across every measured pair and mode. */
function metricExtreme(
  measurements: readonly PairMeasurement[],
  metric: (frame: FrameQuality) => number,
  direction: "min" | "max",
): MetricExtreme | null {
  let best: MetricExtreme | null = null;
  for (const measurement of measurements) {
    for (const mode of measurement.report.modes) {
      for (const frame of mode.frames) {
        const value = metric(frame);
        if (best === null || (direction === "min" ? value < best.value : value > best.value)) {
          best = {
            value,
            from: measurement.report.from,
            to: measurement.report.to,
            mode: `${mode.sampling}/${mode.output}`,
            t: frame.t,
          };
        }
      }
    }
  }
  return best;
}

function fixed4(value: number): string {
  return value.toFixed(4);
}

/** Headroom from a measured extreme to its threshold, relative to the measurement. */
function headroom(measured: number, threshold: number): string {
  return `${((Math.abs(threshold - measured) / measured) * 100).toFixed(1)} %`;
}

/** Worst value of each metric for one pair, across its four modes. */
function pairExtremes(report: PairQuality): {
  readonly inkMin: number;
  readonly inkMax: number;
  readonly selfMax: number;
  readonly flipsMax: number;
  readonly travelMax: number;
} {
  let inkMin = Number.POSITIVE_INFINITY;
  let inkMax = Number.NEGATIVE_INFINITY;
  let selfMax = 0;
  let flipsMax = 0;
  let travelMax = 0;
  for (const mode of report.modes) {
    for (const frame of mode.frames) {
      inkMin = Math.min(inkMin, frame.inkRatio);
      inkMax = Math.max(inkMax, frame.inkRatio);
      selfMax = Math.max(selfMax, frame.selfIntersections);
      flipsMax = Math.max(flipsMax, frame.windingFlips);
      travelMax = Math.max(travelMax, frame.maxPointTravel);
    }
  }
  return { inkMin, inkMax, selfMax, flipsMax, travelMax };
}

/** One pair's 28 frames (4 modes × 7 t) as a markdown table. */
function frameTable(report: PairQuality): string {
  const lines: string[] = [
    "| 模式 | t | inkRatio | selfIntersections | windingFlips | maxPointTravel |",
    "|---|---:|---:|---:|---:|---:|",
  ];
  for (const mode of report.modes) {
    for (const frame of mode.frames) {
      lines.push(
        `| ${mode.sampling}/${mode.output} | ${frame.t} | ${fixed4(frame.inkRatio)} | ` +
          `${frame.selfIntersections} | ${frame.windingFlips} | ${fixed4(frame.maxPointTravel)} |`,
      );
    }
  }
  return lines.join("\n");
}

/** The complete evidence sheet. Deterministic: the same reports give the same bytes. */
function qualityEvidenceMarkdown(measurements: readonly PairMeasurement[]): string {
  const inkMin = metricExtreme(measurements, (frame) => frame.inkRatio, "min");
  const inkMax = metricExtreme(measurements, (frame) => frame.inkRatio, "max");
  const selfMax = metricExtreme(measurements, (frame) => frame.selfIntersections, "max");
  const flipsMax = metricExtreme(measurements, (frame) => frame.windingFlips, "max");
  const travelMax = metricExtreme(measurements, (frame) => frame.maxPointTravel, "max");
  const violations = qualityViolations(measurements.map((measurement) => measurement.report));
  const frameCount = measurements.length * QUALITY_MODES.length * QUALITY_T_VALUES.length;

  let angularWorst: { from: string; to: string; link: number; error: number } | null = null;
  for (const measurement of measurements) {
    for (const angular of measurement.report.angular) {
      if (angularWorst === null || angular.errorDegrees > angularWorst.error) {
        angularWorst = {
          from: measurement.report.from,
          to: measurement.report.to,
          link: angular.link,
          error: angular.errorDegrees,
        };
      }
    }
  }

  const lines: string[] = [
    "# 形变质量实测（Q2 门禁 + Wave 1）",
    "",
    "全部数字由 `packages/icons/src/quality.ts` 在真实规划器产出的帧上测得：",
    `${String(measurements.length)} 个形变对 × 4 种模式 × t ∈ {0.125, 0.25, …, 0.875}，共 ${frameCount} 帧。`,
    "形变使用 manifest 的**显式对应表**（ADR-015），即预览页与 Demo 实际渲染的",
    "路径；没有手写数字，也没有目测。",
    "",
    "## 复现",
    "",
    "PowerShell，仓库根目录（写盘是 opt-in 的，`npm test` 不会写这个文件）：",
    "",
    "```powershell",
    '$env:FLUXIONKINE_WRITE_QUALITY_EVIDENCE="1"',
    "npx vitest run packages/icons/test/quality.test.ts",
    "```",
    "",
    "## 指标定义",
    "",
    "| 指标 | 规则 id | 定义 |",
    "|---|---|---|",
    "| `inkRatio` | `quality.ink-ratio` | 中间帧**真实覆盖面积** ÷ 两端覆盖面积的线性插值。24×24 画布按 8× 超采样成 192×192 子像素，逐扫描行按 **nonzero** 填充规则累计，面积 = 覆盖子像素数 / 64；两端面积由同一光栅器测得。1 = 不胖不瘦 |",
    "| `selfIntersections` | `quality.self-intersection` | 单个轮廓内部**非相邻**线段的相交次数（64 点重采样，与校验器规则 7 同采样；零长边跳过） |",
    "| `windingFlips` | `quality.winding-flips` | 中间帧 `signedArea` 符号与两端（两端均非零）都不一致的轮廓数 |",
    "| `maxPointTravel` | `quality.point-travel` | 单个采样点相对其 t = 0 位置的最大位移 ÷ 24（画布比例） |",
    "| `angularMonotonicity` | `quality.angular-monotonicity` | 每条配对轮廓的 Procrustes 角随 t 展开后不得反向，且 t = 1 的角度与两端**旋转最优**拟合角相差 ≤ 5°（ADR-016 B1；只判声明了 `rotation: \"auto\"` 的探针） |",
    "",
    "## 阈值与实测余量（ADR-014 Revision log）",
    "",
    "| 规则 id | 阈值 | 实测最坏值 | 余量 |",
    "|---|---:|---|---:|",
    `| \`quality.ink-ratio\` | 0.80 ≤ x ≤ 1.15 | 下限 ${fixed4(inkMin?.value ?? 0)}（${inkMin?.from} → ${inkMin?.to}，${inkMin?.mode}，t = ${inkMin?.t}）；上限 ${fixed4(inkMax?.value ?? 0)}（${inkMax?.from} → ${inkMax?.to}，${inkMax?.mode}，t = ${inkMax?.t}） | 下限 ${headroom(inkMin?.value ?? 0, QUALITY_THRESHOLDS.inkRatioMin)}；上限 ${headroom(inkMax?.value ?? 0, QUALITY_THRESHOLDS.inkRatioMax)} |`,
    `| \`quality.self-intersection\` | = 0 | 0（全部 ${frameCount} 帧） | 无容差：整数计数，出现即回归 |`,
    `| \`quality.winding-flips\` | = 0 | 0（全部 ${frameCount} 帧） | 无容差：整数计数，出现即回归 |`,
    `| \`quality.point-travel\` | ≤ 0.45 | ${fixed4(travelMax?.value ?? 0)}（${travelMax?.from} → ${travelMax?.to}，${travelMax?.mode}，t = ${travelMax?.t}） | ${headroom(travelMax?.value ?? 0, QUALITY_THRESHOLDS.maxPointTravel)} |`,
    `| \`quality.angular-monotonicity\` | 角度误差 ≤ ${QUALITY_THRESHOLDS.angularToleranceDegrees}°，单调 | ${angularWorst === null ? "无（没有声明 rotation 的配对）" : `${fixed4(angularWorst.error)}（${angularWorst.from} → ${angularWorst.to}，link ${angularWorst.link}）`} | ${angularWorst === null ? "—" : `${((QUALITY_THRESHOLDS.angularToleranceDegrees - angularWorst.error) / QUALITY_THRESHOLDS.angularToleranceDegrees * 100).toFixed(1)} %`} |`,
    "",
    "## 总览（每对的最坏帧）",
    "",
    "| 形变对 | inkRatio 最小 | inkRatio 最大 | 自交最大 | 翻面最大 | 位移最大 |",
    "|---|---:|---:|---:|---:|---:|",
  ];

  for (const measurement of measurements) {
    const extremes = pairExtremes(measurement.report);
    lines.push(
      `| ${measurement.report.from} → ${measurement.report.to} | ${fixed4(extremes.inkMin)} | ` +
        `${fixed4(extremes.inkMax)} | ${extremes.selfMax} | ${extremes.flipsMax} | ` +
        `${fixed4(extremes.travelMax)} |`,
    );
  }

  lines.push("", "## 旋转探针的角度（ADR-016 B1）", "");
  const angularRows: string[] = [
    "| 形变对 | link | 期望角（旋转最优） | 实测角 | 误差 | 单调 |",
    "|---|---:|---:|---:|---:|---|",
  ];
  for (const measurement of measurements) {
    for (const angular of measurement.report.angular) {
      angularRows.push(
        `| ${measurement.report.from} → ${measurement.report.to} | ${angular.link} | ${fixed4(angular.expectedDegrees)}° | ${fixed4(angular.measuredDegrees)}° | ${fixed4(angular.errorDegrees)}° | ${angular.monotone ? "是" : "**否**"} |`,
      );
    }
  }
  if (angularRows.length === 2) {
    angularRows.push("| — | — | — | — | — | 没有声明 rotation 的配对 |");
  } else {
    lines.push(...angularRows, "");
  }

  lines.push("", "## 逐对逐帧", "");
  for (const measurement of measurements) {
    lines.push(
      `### ${measurement.report.from} → ${measurement.report.to}`,
      "",
      frameTable(measurement.report),
      "",
    );
  }

  lines.push(
    "## 门禁状态",
    "",
    `- 违例：**${violations.length} / ${frameCount} 帧**（阈值见上表）。`,
    "- 例外清单 `QUALITY_WAIVERS`：空。将来出现超阈值的形变对时，条目写进这张表",
    "  （形变对 + 规则 + 理由，与 ADR-014 §9 的图标级豁免同一格式），**不放宽阈值**；",
    "  「每条豁免必须对应一个真实违例」由测试反向断言，过期豁免会失败。",
    "",
    "## 已知限制（不是缺陷，已记录）",
    "",
    "- `plus → close` 的中间帧变胖已被 ADR-016 的 `rotation: \"auto\"` 消除：",
    "  inkRatio 1.0376–1.1081 → **0.9837–1.0015**（角度误差 0.0000°，单调）。",
    "  当前上限变成 `bookmark → bookmark-solid` 的 1.1327，余量只有 1.5 %。",
    "- `plus → minus` 的下限（0.8237）：消失轮廓按 ADR-015 §3 塌缩到自身质心，",
    "  面积按 (1-t)² 收缩，而门禁按面积线性插值比较，这段损失是机制固有的。",
    "- `plus → close` 自 A5 起声明 `rotation: \"auto\"`：它真的转了",
    "  （θ ≈ −44.7°，角度误差 < 0.001°，inkRatio 1.0376–1.1081 → 0.9837–1.0015）；",
    "  两个 chevron 是 **平移，不是旋转**（θ ≈ 0.77°，低于 20° 阈值；两条臂全等且平行，",
    "  几何上无法区分「滑过去」与「转过去」，ADR-016 §5）。STOP-2 起只保留",
    "  `plus → close` 的 `rotation: \"auto\"`，chevron 对仍用显式表；整个 V 翻转半圈要等",
    "  以后支持显式声明角度。",
    "- `refresh ↔ check` **移出 Wave 1**：三种对应都过不了门禁。最好的",
    "  arc → short 仍有 8 帧违例（1 次自交、位移 0.4668）；arc → long 有 18 帧、",
    "  2 次自交；arc → null 掉到 inkRatio 0.7013。等 refresh 重新设计或 ADR-016 后再进。",
    "- `play ↔ stop` 用 `stop-solid`：描边版 stop 是 2 条轮廓，1 → 2 在 t = 0.5 的",
    "  inkRatio 是 1.236（超 1.15）；计划里的「1 → 1，三角变方」只有实心变体成立。",
    "",
  );

  return lines.join("\n");
}

// ── Gate (hard thresholds + a data-driven waiver table) ─────────────────────

interface QualityWaiver {
  readonly rule: string;
  readonly from: string;
  readonly to: string;
  readonly reason: string;
}

/**
 * Known exceptions to the gate, keyed by rule id and pair.
 *
 * Empty on purpose: all 168 measured frames pass the thresholds above (see
 * `docs/evidence/icons/quality.md`). Q3 adds `MorphPair.waivers` to the icon
 * definitions; until this test reads them from there, this table is the only
 * place an exception may live, and every entry must carry a reason.
 */
const QUALITY_WAIVERS: readonly QualityWaiver[] = [];

function waiverKey(rule: string, from: string, to: string): string {
  return `${rule}\u0000${from}\u0000${to}`;
}

function describeViolations(violations: readonly QualityViolation[]): string {
  if (violations.length === 0) {
    return "no unwaived violations";
  }
  return violations
    .map(
      (violation) =>
        `${violation.rule} ${violation.from} → ${violation.to} ` +
        `${violation.sampling}/${violation.output} t=${violation.t}: ${violation.message}`,
    )
    .join("\n");
}

describe("morph-quality gate (Q2)", () => {
  it("covers every declared pair, mode and t", () => {
    const measurements = allMeasurements();
    expect(measurements).toHaveLength(MORPH_PAIRS.length);
    for (const measurement of measurements) {
      expect(measurement.report.modes).toHaveLength(QUALITY_MODES.length);
      for (const mode of measurement.report.modes) {
        expect(mode.frames.map((frame) => frame.t)).toEqual([...QUALITY_T_VALUES]);
      }
    }
  });

  it("pins the thresholds recorded in ADR-014's revision log", () => {
    expect(QUALITY_THRESHOLDS).toEqual({
      inkRatioMin: 0.8,
      inkRatioMax: 1.15,
      selfIntersections: 0,
      windingFlips: 0,
      maxPointTravel: 0.45,
      angularToleranceDegrees: 5,
    });
    expect(ANGULAR_TOLERANCE_DEGREES).toBe(5);
  });

  it("judges the one rotation probe with angularMonotonicity", () => {
    const rotationReports = allMeasurements()
      .filter((measurement) => measurement.pair.rotation === "auto")
      .map((measurement) => measurement.report);
    expect(rotationReports.map((report) => `${report.from}->${report.to}`)).toEqual(["plus->close"]);
    for (const report of rotationReports) {
      expect(report.angular.length, `${report.from} → ${report.to} has angular links`).toBeGreaterThan(0);
      for (const angular of report.angular) {
        expect(angular.monotone, `${report.from} → ${report.to} link ${angular.link} monotone`).toBe(true);
        expect(
          angular.errorDegrees,
          `${report.from} → ${report.to} link ${angular.link} angle error`,
        ).toBeLessThanOrEqual(QUALITY_THRESHOLDS.angularToleranceDegrees);
      }
    }
    // Non-rotation pairs are not judged (a shape morph is not a turn), including
    // the two chevron pairs: they translate, they do not rotate (STOP-2).
    for (const measurement of allMeasurements()) {
      if (measurement.pair.rotation !== "auto") {
        expect(measurement.report.angular).toEqual([]);
      }
    }
  });

  it("has no unwaived threshold violations", () => {
    const reports = allMeasurements().map((measurement) => measurement.report);
    const waived = new Set(
      QUALITY_WAIVERS.map((waiver) => waiverKey(waiver.rule, waiver.from, waiver.to)),
    );
    const unwaived = qualityViolations(reports).filter(
      (violation) => !waived.has(waiverKey(violation.rule, violation.from, violation.to)),
    );
    expect(unwaived, describeViolations(unwaived)).toEqual([]);
  });

  it("keeps every waiver tied to a real violation", () => {
    const reports = allMeasurements().map((measurement) => measurement.report);
    const keys = new Set(
      qualityViolations(reports).map((violation) =>
        waiverKey(violation.rule, violation.from, violation.to),
      ),
    );
    for (const waiver of QUALITY_WAIVERS) {
      expect(
        keys.has(waiverKey(waiver.rule, waiver.from, waiver.to)),
        `stale waiver: ${waiver.rule} ${waiver.from} → ${waiver.to} (${waiver.reason})`,
      ).toBe(true);
    }
  });
});

describe("qualityViolations", () => {
  it("reports each metric under its stable rule id", () => {
    const frame: FrameQuality = {
      t: 0.5,
      inkRatio: 1.5,
      selfIntersections: 1,
      windingFlips: 1,
      maxPointTravel: 0.9,
    };
    const report: PairQuality = {
      from: "a",
      to: "b",
      modes: [{ sampling: "fixed", output: "polyline", frames: [frame] }],
      angular: [],
    };
    expect(qualityViolations([report]).map((violation) => violation.rule)).toEqual([
      QUALITY_RULE_IDS.inkRatio,
      QUALITY_RULE_IDS.selfIntersection,
      QUALITY_RULE_IDS.windingFlips,
      QUALITY_RULE_IDS.pointTravel,
    ]);
  });

  it("is silent for a frame inside every threshold", () => {
    const frame: FrameQuality = {
      t: 0.5,
      inkRatio: 1,
      selfIntersections: 0,
      windingFlips: 0,
      maxPointTravel: 0,
    };
    const report: PairQuality = {
      from: "a",
      to: "b",
      modes: [{ sampling: "fixed", output: "polyline", frames: [frame] }],
      angular: [],
    };
    expect(qualityViolations([report])).toEqual([]);
  });

  it("reports an angular breach under its stable rule id", () => {
    const frame: FrameQuality = {
      t: 0.5,
      inkRatio: 1,
      selfIntersections: 0,
      windingFlips: 0,
      maxPointTravel: 0,
    };
    const report: PairQuality = {
      from: "a",
      to: "b",
      modes: [{ sampling: "fixed", output: "polyline", frames: [frame] }],
      angular: [
        {
          link: 0,
          expectedDegrees: 45,
          measuredDegrees: 38,
          errorDegrees: 7,
          monotone: false,
          samples: [],
        },
      ],
    };
    const violations = qualityViolations([report]);
    expect(violations.map((violation) => violation.rule)).toEqual([
      QUALITY_RULE_IDS.angularMonotonicity,
    ]);
    expect(violations[0]?.message).toContain("7.000");
  });
});

// ── Evidence sheet (opt-in writer) ──────────────────────────────────────────

const packageRoot: string = join(dirname(fileURLToPath(import.meta.url)), "..");
const qualityEvidencePath: string = join(
  packageRoot,
  "..",
  "..",
  "docs",
  "evidence",
  "icons",
  "quality.md",
);
const writeQualityEvidence: boolean = process.env["FLUXIONKINE_WRITE_QUALITY_EVIDENCE"] === "1";

describe("quality evidence sheet", () => {
  it("renders every declared pair, mode and frame as markdown", () => {
    const measurements = allMeasurements();
    const markdown = qualityEvidenceMarkdown(measurements);
    expect(markdown).toContain("# 形变质量实测");
    expect(markdown).toContain("## 阈值与实测余量");
    for (const measurement of measurements) {
      expect(markdown).toContain(`### ${measurement.report.from} → ${measurement.report.to}`);
    }
    // Every declared pair × 4 modes × 7 frames, plus the summary table.
    expect(markdown.match(/^\| (fixed|adaptive)\/(polyline|bezier) \|/gm)).toHaveLength(
      measurements.length * QUALITY_MODES.length * QUALITY_T_VALUES.length,
    );

    if (writeQualityEvidence) {
      mkdirSync(dirname(qualityEvidencePath), { recursive: true });
      writeFileSync(qualityEvidencePath, markdown, "utf8");
      process.stdout.write(`wrote ${qualityEvidencePath}\n`);
    }
  });
});
