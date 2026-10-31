/**
 * Validator tests (P1 gate: every rule has at least one positive and one
 * negative case).
 *
 * Fixtures are built from the construct library 鈥?no hand-written path data 鈥? * so a rule failure can only come from the rule or from the primitive, never
 * from a typo in a fixture string.
 */

import type { Contour, Point, Segment } from "@fluxionkine/geometry";
import { describe, expect, it } from "vitest";

import {
  closedContour,
  frame,
  pill,
  polar,
  polygon,
  ring,
  reverseSpec,
} from "../src/construct/index";
import type { ContourRole, ContourSpec, IconDefinition } from "../src/construct/types";
import { validateIcon, validateMorphPair, validateSet, validateSvgText, inkMedianOf } from "../src/validate";
import type { Finding, IconReport, MorphPair } from "../src/validate";
import { pathDataOf } from "../src/write";

function iconOf(id: string, contours: readonly ContourSpec[]): IconDefinition {
  return { id, family: "test", concept: "test fixture", contours };
}

function specOf(
  contour: Contour,
  role: ContourRole = "outer",
  name = "custom",
  anchors: readonly Point[] = [],
): ContourSpec {
  return { role, name, contour, anchors };
}

function rules(report: IconReport): string[] {
  return report.findings.map((finding) => finding.rule);
}

function findingsFor(report: IconReport, rule: string): Finding[] {
  return report.findings.filter((finding) => finding.rule === rule);
}

function regularPolygon(count: number, centre: Point, radius: number): Point[] {
  return Array.from({ length: count }, (_, index) => polar(centre, -90 + (index * 360) / count, radius));
}

const GOOD = iconOf("good", [
  pill([4, 6], [20, 6], { name: "top bar" }),
  pill([4, 12], [20, 12], { name: "middle bar" }),
  pill([4, 18], [20, 18], { name: "bottom bar" }),
]);

describe("a well-formed icon", () => {
  it("raises no findings at all", () => {
    const report = validateIcon(GOOD);
    expect(report.findings).toEqual([]);
    expect(report.errors).toBe(0);
    expect(report.warnings).toBe(0);
    expect(report.ok).toBe(true);
  });
});

// 鈹€鈹€ Rule 1: document shape 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("svg.document", () => {
  it("rejects a document without a path", () => {
    const findings = validateSvgText("<svg></svg>");
    expect(findings.some((finding) => finding.rule === "svg.attributes")).toBe(true);
  });

  it("rejects a non-svg root", () => {
    const findings = validateSvgText("<div></div>");
    expect(findings.some((finding) => finding.rule === "svg.document")).toBe(true);
  });

  it("rejects comments", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><!-- x --><path fill="currentColor" d="M0 0 Z"/></svg>',
    );
    expect(findings.some((finding) => finding.rule === "svg.document")).toBe(true);
  });

  it("accepts the generated document", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>a</title><path fill="currentColor" d="M4 5 L20 5 L20 7 L4 7 Z"/></svg>',
    );
    expect(findings).toEqual([]);
  });
});

describe("svg.attributes", () => {
  it("rejects a wrong viewBox", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="currentColor" d="M4 5 L20 5 Z"/></svg>',
    );
    expect(findings.some((finding) => finding.rule === "svg.attributes")).toBe(true);
  });

  it("rejects extra root attributes and a missing fill", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24"><path d="M4 5 L20 5 L20 7 Z"/></svg>',
    );
    expect(findings.filter((finding) => finding.rule === "svg.attributes").length).toBeGreaterThanOrEqual(2);
  });
});

describe("svg.elements", () => {
  it("rejects a non-path element", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M4 5 L20 5 Z"/><circle cx="1" cy="1" r="1"/></svg>',
    );
    expect(findings.some((finding) => finding.rule === "svg.elements")).toBe(true);
  });
});

// 鈹€鈹€ Rules 2鈥?: commands and numbers 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("path.commands", () => {
  it("rejects relative commands", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="m4 5 l16 0 l0 2 z"/></svg>',
    );
    expect(findings.some((finding) => finding.rule === "path.commands")).toBe(true);
  });

  it("rejects H and V", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M4 5 H20 V7 Z"/></svg>',
    );
    expect(findings.filter((finding) => finding.rule === "path.commands")).toHaveLength(2);
  });

  it("accepts M L C Z", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M4 5 L20 5 C21 5 21 7 20 7 Z"/></svg>',
    );
    expect(findings).toEqual([]);
  });
});

describe("path.precision", () => {
  it("rejects a third decimal", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M4.123 5 L20 5 L20 7 Z"/></svg>',
    );
    expect(findings.some((finding) => finding.rule === "path.precision")).toBe(true);
  });

  it("rejects a redundant leading zero", () => {
    const findings = validateSvgText(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M0.5 5 L20 5 L20 7 Z"/></svg>',
    );
    expect(findings.some((finding) => finding.rule === "path.precision")).toBe(true);
  });
});

// 鈹€鈹€ Rule 4: grid 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("grid.anchors", () => {
  it("warns about an anchor off the 0.5 grid", () => {
    const report = validateIcon(iconOf("off-grid", [pill([4.3, 6], [20, 6])]));
    expect(findingsFor(report, "grid.anchors")).toHaveLength(1);
    expect(findingsFor(report, "grid.anchors")[0]?.severity).toBe("warning");
  });

  it("says nothing when every anchor is a half unit", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("grid.anchors");
  });
});

// 鈹€鈹€ Rules 5鈥?: structure and winding 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("path.closure", () => {
  it("rejects an open sub-path", () => {
    const open: Contour = { segments: [pill([4, 6], [20, 6]).contour.segments[0]?.type === "M" ? { type: "M", to: [4, 5] } : { type: "M", to: [4, 5] }, { type: "L", to: [20, 5] }], closed: false, degenerate: false };
    const report = validateIcon(iconOf("open", [specOf(open)]));
    expect(findingsFor(report, "path.closure").length).toBeGreaterThan(0);
  });

  it("accepts closed sub-paths", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("path.closure");
  });
});

describe("path.duplicate", () => {
  it("rejects a zero-length line", () => {
    const doubled: Segment[] = [
      { type: "M", to: [4, 5] },
      { type: "L", to: [4, 5] },
      { type: "L", to: [20, 5] },
      { type: "L", to: [20, 7] },
      { type: "Z" },
    ];
    const report = validateIcon(iconOf("doubled", [specOf(closedContour(doubled))]));
    expect(findingsFor(report, "path.duplicate").length).toBeGreaterThan(0);
  });
});

describe("winding.role", () => {
  it("rejects an outer contour that runs counter-clockwise", () => {
    const report = validateIcon(iconOf("flipped", [reverseSpec(pill([4, 6], [20, 6]))]));
    expect(findingsFor(report, "winding.role")).toHaveLength(1);
    expect(findingsFor(report, "winding.role")[0]?.severity).toBe("error");
  });

  it("accepts the declared windings", () => {
    const report = validateIcon(iconOf("ringed", ring({ centre: [12, 12], radius: 5 })));
    expect(rules(report)).not.toContain("winding.role");
  });
});

// 鈹€鈹€ Rule 7: self-intersection 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("path.self-intersection", () => {
  it("rejects a bow tie", () => {
    const bowTie: Segment[] = [
      { type: "M", to: [4, 4] },
      { type: "L", to: [20, 20] },
      { type: "L", to: [20, 4] },
      { type: "L", to: [4, 20] },
      { type: "Z" },
    ];
    const report = validateIcon(iconOf("bow-tie", [specOf(closedContour(bowTie))]));
    expect(findingsFor(report, "path.self-intersection").length).toBeGreaterThan(0);
  });

  it("accepts simple contours", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("path.self-intersection");
  });
});

// 鈹€鈹€ Rules 8鈥?0: holes, unions, spacing 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("hole.containment", () => {
  it("rejects a hole that no outer contour contains", () => {
    const [outer] = ring({ centre: [12, 12], radius: 5 });
    const strayHole = reverseSpec({
      role: "hole",
      name: "stray hole",
      contour: frame({ x: 3, y: 3, width: 4, height: 4, radius: 0 })[1]?.contour ?? GOOD.contours[0]!.contour,
      anchors: [],
    });
    const report = validateIcon(
      iconOf("stray", [outer ?? GOOD.contours[0]!, specOf(strayHole.contour, "hole", "stray hole")]),
    );
    expect(findingsFor(report, "hole.containment").length).toBeGreaterThan(0);
  });

  it("rejects a hole that only partly overlaps", () => {
    const bar = pill([4, 6], [20, 6]);
    const overlapHole = reverseSpec({
      role: "hole",
      name: "half-out hole",
      contour: ring({ centre: [12, 5], radius: 2 })[0]?.contour ?? bar.contour,
      anchors: [],
    });
    const report = validateIcon(iconOf("half-out", [bar, specOf(overlapHole.contour, "hole", "half-out hole")]));
    expect(findingsFor(report, "hole.containment").length).toBeGreaterThan(0);
  });

  it("accepts a concentric hole", () => {
    const report = validateIcon(iconOf("concentric", ring({ centre: [12, 12], radius: 5 })));
    expect(rules(report)).not.toContain("hole.containment");
  });
});

describe("union.overlap", () => {
  it("records an overlapping pair as a union", () => {
    const { contours } = goodCross();
    const report = validateIcon(iconOf("cross", contours));
    const unions = findingsFor(report, "union.overlap");
    expect(unions).toHaveLength(1);
    expect(unions[0]?.severity).toBe("info");
    expect(report.errors).toBe(0);
  });

  it("records nothing for separate contours", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("union.overlap");
  });
});

describe("spacing.minimum", () => {
  it("warns when two contours are closer than 2 units", () => {
    const report = validateIcon(
      iconOf("close-bars", [pill([4, 6], [20, 6]), pill([4, 9], [20, 9])]),
    );
    const spacing = findingsFor(report, "spacing.minimum");
    expect(spacing).toHaveLength(1);
    expect(spacing[0]?.severity).toBe("warning");
  });

  it("says nothing when the gap is at least 2", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("spacing.minimum");
  });
});

describe("detail.minimum", () => {
  it("warns about a thin bar", () => {
    const report = validateIcon(iconOf("thin", [pill([4, 6], [20, 6], { weight: 0.6 })]));
    const detail = findingsFor(report, "detail.minimum");
    expect(detail).toHaveLength(1);
    expect(detail[0]?.severity).toBe("warning");
  });

  it("says nothing about a 2-unit bar", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("detail.minimum");
  });
});

// 鈹€鈹€ Rule 12: budgets 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("complexity", () => {
  it("warns above the contour target and errors above the limit", () => {
    const many = (count: number): IconDefinition =>
      iconOf(
        `many-${count}`,
        Array.from({ length: count }, (_, index) => pill([2, 2 + index], [22, 2 + index])),
      );
    expect(findingsFor(validateIcon(many(7)), "complexity.contours")[0]?.severity).toBe("warning");
    expect(findingsFor(validateIcon(many(11)), "complexity.contours")[0]?.severity).toBe("error");
  });

  it("warns above the cubic target and errors above the limit", () => {
    const thirteen = polygon({ points: regularPolygon(13, [12, 12], 9), radius: 1 });
    expect(findingsFor(validateIcon(iconOf("thirteen", [thirteen])), "complexity.cubics")[0]?.severity).toBe(
      "warning",
    );
    const twentyFive = polygon({ points: regularPolygon(25, [12, 12], 9), radius: 0.5 });
    expect(
      findingsFor(validateIcon(iconOf("twenty-five", [twentyFive])), "complexity.cubics")[0]?.severity,
    ).toBe("error");
  });

  it("warns above the total segment target", () => {
    const sixty = polygon({ points: regularPolygon(60, [12, 12], 10) });
    expect(findingsFor(validateIcon(iconOf("sixty", [sixty])), "complexity.segments")[0]?.severity).toBe(
      "warning",
    );
  });
});

// 鈹€鈹€ Rule 13: bounds 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("bounds", () => {
  it("errors when the shape leaves the canvas", () => {
    const report = validateIcon(iconOf("outside", [pill([4, 0.5], [20, 0.5])]));
    expect(findingsFor(report, "bounds.canvas")).toHaveLength(1);
  });

  it("warns when the shape leaves the safe area", () => {
    const report = validateIcon(iconOf("edge", [pill([2, 6], [20, 6])]));
    expect(findingsFor(report, "bounds.safe-area")[0]?.severity).toBe("warning");
  });

  it("says nothing for a shape inside 2..22", () => {
    expect(rules(validateIcon(GOOD))).not.toContain("bounds.canvas");
    expect(rules(validateIcon(GOOD))).not.toContain("bounds.safe-area");
  });
});

// 鈹€鈹€ Rule 14: start point 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("start.canonical", () => {
  it("warns when the contour starts away from the topmost-leftmost point", () => {
    const triangle = polygon({
      points: [
        [8, 19],
        [8, 5],
        [19, 12],
      ],
    });
    const report = validateIcon(iconOf("start-off", [triangle]));
    expect(findingsFor(report, "start.canonical")[0]?.severity).toBe("warning");
  });

  it("says nothing when the start is canonical", () => {
    const triangle = polygon({
      points: [
        [8, 5],
        [19, 12],
        [8, 19],
      ],
    });
    expect(rules(validateIcon(iconOf("start-on", [triangle])))).not.toContain("start.canonical");
  });
});

// 鈹€鈹€ Rules 15鈥?6: morph pairs 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

describe("morph pairs", () => {
  const from = iconOf("from", [pill([4, 6], [20, 6]), pill([4, 12], [20, 12]), pill([4, 18], [20, 18])]);
  const to = iconOf("to", [pill([6.7, 6.7], [17.3, 17.3]), pill([6.7, 17.3], [17.3, 6.7])]);

  it("rejects an incomplete contour map", () => {
    const pair: MorphPair = {
      from: "from",
      to: "to",
      contourMap: [
        { from: 0, to: 0 },
        { from: 2, to: 1 },
      ],
    };
    const findings = validateMorphPair(pair, from, to);
    expect(findings.filter((finding) => finding.rule === "morph.contour-map")[0]?.severity).toBe("error");
  });

  it("rejects a map that forgets a target-side contour", () => {
    // The source side is complete; target contour 1 has no link at all, so it
    // would appear unannounced (the pre-ADR-015 rule only checked the source).
    const pair: MorphPair = {
      from: "from",
      to: "to",
      contourMap: [
        { from: 0, to: 0 },
        { from: 1, to: null },
        { from: 2, to: null },
      ],
    };
    const findings = validateMorphPair(pair, from, to);
    const map = findings.filter((finding) => finding.rule === "morph.contour-map");
    expect(map[0]?.severity).toBe("error");
    expect(map.some((finding) => finding.message.includes("target contour 1"))).toBe(true);
  });

  it("rejects an out-of-range index and a double claim", () => {
    const pair: MorphPair = {
      from: "from",
      to: "to",
      contourMap: [
        { from: 0, to: 0 },
        { from: 1, to: 0 },
        { from: 2, to: 5 },
      ],
    };
    const findings = validateMorphPair(pair, from, to);
    expect(findings.filter((finding) => finding.rule === "morph.contour-map").length).toBeGreaterThanOrEqual(2);
  });

  it("accepts a complete map and flags disagreement with the matcher", () => {
    const agreed: MorphPair = {
      from: "from",
      to: "to",
      contourMap: [
        { from: 0, to: 0 },
        { from: 1, to: null },
        { from: 2, to: 1 },
      ],
    };
    const findings = validateMorphPair(agreed, from, to);
    expect(findings.filter((finding) => finding.rule === "morph.contour-map")).toEqual([]);
    // The matcher's own answer is reported when it differs, and only as info:
    // the declared table is authoritative since ADR-015.
    for (const finding of findings) {
      expect(finding.severity).not.toBe("error");
      if (finding.rule === "morph.match-agreement") {
        expect(finding.severity).toBe("info");
      }
    }
  });
});

/** Two crossing capsules, the 鉁?锛?style union. */
function goodCross(): { contours: readonly ContourSpec[] } {
  return {
    contours: [
      pill([6.7, 6.7], [17.3, 17.3], { name: "down stroke" }),
      pill([6.7, 17.3], [17.3, 6.7], { name: "up stroke" }),
    ],
  };
}

describe("waivers", () => {
  /**
   * A 45-degree capsule whose start is the cap tangent, so the topmost point is
   * 15.67 units away: exactly the deviation ADR-014 D-04 accepts.
   */
  function diagonalIcon(): IconDefinition {
    // The explicit anchor keeps `grid.anchors` quiet: a 45-degree capsule's cap
    // centres are irrational, so the declared design key is its centre.
    return iconOf("diagonal", [
      pill([6.7, 17.3], [17.3, 6.7], { name: "diagonal", anchors: [[12, 12]] }),
    ]);
  }

  it("starts from a real warning that the test can see", () => {
    const report = validateIcon(diagonalIcon());
    expect(findingsFor(report, "start.canonical")[0]?.severity).toBe("warning");
    expect(report.warnings).toBe(1);
    expect(report.waived).toBe(0);
  });

  it("demotes a warning to info and keeps the reason", () => {
    const icon: IconDefinition = {
      ...diagonalIcon(),
      waivers: [
        {
          rule: "start.canonical",
          contour: "diagonal",
          reason: "a diagonal capsule starts at its cap tangent",
        },
      ],
    };
    const report = validateIcon(icon);
    expect(report.errors).toBe(0);
    expect(report.warnings).toBe(0);
    expect(report.waived).toBe(1);
    expect(report.ok).toBe(true);

    const finding = findingsFor(report, "start.canonical")[0];
    expect(finding?.severity).toBe("info");
    expect(finding?.waiver).toEqual({
      rule: "start.canonical",
      reason: "a diagonal capsule starts at its cap tangent",
    });
    expect(finding?.message).toContain("[waived: a diagonal capsule starts at its cap tangent]");
  });

  it("rejects a waiver on a rule that can be an error", () => {
    const icon: IconDefinition = {
      ...diagonalIcon(),
      waivers: [{ rule: "path.self-intersection", reason: "looks fine to me" }],
    };
    const report = validateIcon(icon);
    expect(findingsFor(report, "waiver.rule")[0]?.severity).toBe("error");
    expect(report.ok).toBe(false);
    // The warning it did not waive is still there.
    expect(report.warnings).toBe(1);
  });

  it("cannot silence an error even when the rule looks waivable", () => {
    // `bounds.canvas` is out of the waivable set, so the waiver is itself an
    // error and the geometry error survives.
    const outside = iconOf("outside", [pill([-4, 12], [12, 12], { name: "bar" })]);
    const icon: IconDefinition = {
      ...outside,
      waivers: [{ rule: "bounds.canvas", reason: "intended to bleed" }],
    };
    const report = validateIcon(icon);
    expect(findingsFor(report, "bounds.canvas")[0]?.severity).toBe("error");
    expect(findingsFor(report, "waiver.rule")[0]?.severity).toBe("error");
    expect(report.ok).toBe(false);
  });

  it("rejects a blank reason", () => {
    const icon: IconDefinition = {
      ...diagonalIcon(),
      waivers: [{ rule: "start.canonical", reason: "   " }],
    };
    const report = validateIcon(icon);
    expect(findingsFor(report, "waiver.reason")[0]?.severity).toBe("error");
    expect(report.ok).toBe(false);
  });

  it("rejects an unknown contour name", () => {
    const icon: IconDefinition = {
      ...diagonalIcon(),
      waivers: [{ rule: "start.canonical", contour: "no such contour", reason: "typo" }],
    };
    const report = validateIcon(icon);
    expect(findingsFor(report, "waiver.contour")[0]?.severity).toBe("error");
    expect(report.warnings).toBe(1);
  });

  it("flags a waiver that matches nothing", () => {
    const icon: IconDefinition = {
      ...diagonalIcon(),
      waivers: [{ rule: "detail.minimum", reason: "cannot happen here" }],
    };
    const report = validateIcon(icon);
    expect(findingsFor(report, "waiver.unused")[0]?.severity).toBe("warning");
    expect(report.warnings).toBe(2);
  });

  it("a rule-only waiver covers every finding of that rule", () => {
    const icon: IconDefinition = {
      ...iconOf("two-diagonals", [
        pill([6.7, 17.3], [17.3, 6.7], { name: "falling", anchors: [[12, 12]] }),
        pill([6.7, 6.7], [17.3, 17.3], { name: "rising", anchors: [[12, 12]] }),
      ]),
      waivers: [{ rule: "start.canonical", reason: "both are diagonal capsules" }],
    };
    const report = validateIcon(icon);
    expect(report.warnings).toBe(0);
    expect(report.waived).toBeGreaterThanOrEqual(1);
    for (const finding of findingsFor(report, "start.canonical")) {
      expect(finding.severity).toBe("info");
    }
  });
});

describe("serialized output is what the validator reads", () => {
  it("writes and re-reads the same contour count", () => {
    const d = pathDataOf(GOOD);
    expect(d.match(/M/g)).toHaveLength(3);
  });
});

// ── Rule 17: corner radii by construct type ────────────────────────────────

describe("corner.radius-range", () => {
  it("accepts the frame radii in {1, 2}", () => {
    for (const radius of [1, 2]) {
      const report = validateIcon(iconOf(`frame-${radius}`, frame({ x: 4, y: 4, width: 16, height: 16, radius })));
      expect(findingsFor(report, "corner.radius-range"), `radius ${radius}`).toEqual([]);
    }
  });

  it("warns about a frame radius outside {1, 2}", () => {
    const report = validateIcon(iconOf("frame-3", frame({ x: 4, y: 4, width: 16, height: 16, radius: 3 })));
    const findings = findingsFor(report, "corner.radius-range");
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]?.severity).toBe("warning");
  });

  it("caps a sharp polygon tip at 1 and a round lobe at 2.6", () => {
    const sharp = polygon({
      points: [
        [12, 4],
        [4, 20],
        [20, 20],
      ],
      radius: 2,
    });
    const report = validateIcon(iconOf("sharp", [sharp]));
    expect(findingsFor(report, "corner.radius-range").length).toBeGreaterThan(0);

    const lobe = polygon({
      points: [
        [12, 4],
        [18, 8],
        [18, 20],
        [6, 20],
        [6, 8],
      ],
      radius: 2.4,
    });
    expect(findingsFor(validateIcon(iconOf("lobe", [lobe])), "corner.radius-range")).toEqual([]);
  });

  it("never fillets a reflex vertex", () => {
    const notched = polygon({
      points: [
        [6, 4],
        [18, 4],
        [18, 20],
        [12, 15],
        [6, 20],
      ],
      radius: 0.5,
    });
    const report = validateIcon(iconOf("notched", [notched]));
    const findings = findingsFor(report, "corner.radius-range");
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]?.message).toContain("reflex");
  });

  it("allows a solid polygon up to 2.5 and the hole its own cap", () => {
    const solid = polygon({
      points: [
        [7, 4.5],
        [20, 12],
        [7, 19.5],
      ],
      radius: 2.5,
      solid: true,
    });
    expect(findingsFor(validateIcon(iconOf("solid", [solid])), "corner.radius-range")).toEqual([]);
  });
});

// ── Rule 18: ink outlier against the variant median ────────────────────────

describe("ink.outlier", () => {
  const bar = (id: string): IconDefinition => iconOf(id, [pill([4, 6], [20, 6])]);
  const big = (id: string, waivers?: IconDefinition["waivers"]): IconDefinition => ({
    ...iconOf(id, frame({ x: 3, y: 3, width: 18, height: 18, radius: 2 })),
    ...(waivers === undefined ? {} : { waivers }),
  });

  it("stays silent without the set context and on in-family icons", () => {
    const { reports } = validateSet([bar("a"), bar("b"), big("c")], []);
    expect(reports[0]?.warnings).toBe(0);
    expect(reports[1]?.warnings).toBe(0);
    expect(reports[2]?.findings.filter((finding) => finding.rule === "ink.outlier")).toHaveLength(1);
    // Icon-local validation cannot judge ink: the rule needs the median.
    expect(findingsFor(validateIcon(big("c")), "ink.outlier")).toEqual([]);
  });

  it("compares solid variants only with other solid variants", () => {
    const solidBig: IconDefinition = { ...big("big-solid"), variant: "solid", baseId: "big" };
    const { reports } = validateSet([bar("a"), bar("b"), solidBig], []);
    const report = reports.find((candidate) => candidate.id === "big-solid");
    expect(report?.findings.filter((finding) => finding.rule === "ink.outlier")).toEqual([]);
  });

  it("can be waived with a reason, like every advisory rule", () => {
    const { reports } = validateSet(
      [bar("a"), bar("b"), big("c", [{ rule: "ink.outlier", reason: "confirmed silhouette probe" }])],
      [],
    );
    const report = reports[2];
    expect(report?.warnings).toBe(0);
    expect(report?.waived).toBe(1);
    expect(findingsFor(report as IconReport, "ink.outlier")[0]?.severity).toBe("info");
  });

  it("computes the median of both odd and even lists", () => {
    expect(inkMedianOf([3, 1, 2])).toBe(2);
    expect(inkMedianOf([4, 1, 3, 2])).toBe(2.5);
    expect(inkMedianOf([])).toBe(0);
  });
});
