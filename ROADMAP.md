# Roadmap

## v0.1 — Engine ✅ milestone complete 2026-10-30 (not published)

Goal: prove the engine architecture. Pass = four demos on one shared core.

"Complete" means the milestone gate passed. The engine packages are still
`0.0.0` / `private`; the icon set is the first publishable package
(`@fluxionkine/icons@0.1.0`, publish-ready, see ADR-014 §5). The npm scope,
actual upload and the remaining package licenses are still owner decisions.

| Milestone | Scope | Status |
|---|---|---|
| **M1 Core** | MotionValue, Scheduler (Browser + Manual), Spring, Tween, NumberPlan, driver ownership, `bindStyle` | ✅ [gate](docs/reports/m1-gate.md) |
| ∥ Morph spike | ☰ → × prototype with fixed sampling (S-01/S-02) | ⏭ folded into M2/M3: ADR-005 held, so the throwaway prototype was not needed |
| **M2 Geometry** | parse, normalize, primitives → path, sample, match, align, measure, corpus harness | ✅ [gate](docs/reports/m2-gate.md) |
| **M3 Morph** | MorphPlanner, MorphPlan, LRU cache; ColorPlan, TransformPlan; benchmarks | ✅ [gate](docs/reports/m3-gate.md) |
| **M4 DOM + Playground** | attribute / transform bindings, playground with four demos | ✅ [gate](docs/reports/v0.1-release-gate.md) |

### Demos (local-only `apps/playground`, hash `#a`..`#d`; not tracked)

- **A Spring** — SpringDriver → MotionValue → `bindStyle` (click to toggle, interruptible)
- **B Colour** — TweenDriver → progress → ColorPlan → `bindStyle(backgroundColor)`
- **C Transform** — SpringDriver → progress → TransformPlan → `bindTransform`
- **D Morph** — SpringDriver → progress → MorphPlan → `bindAttribute(path, "d")`

### What v0.1 proved

- Drivers move numbers only; plans map progress to anything; bindings write the DOM.
  Four unrelated output types (number, colour, transform, path) share one core.
- The analytic spring is frame-rate independent: same `t`, same value, no matter
  the delta sequence (ADR-007).
- Velocity handoff is visible: interrupting a spring mid-flight bends the motion
  instead of restarting it (ADR-003, measured in the M1 evidence).
- The geometry parser handles 6545 in-scope icons out of 6953 with zero failures
  ([corpus report](docs/reports/corpus-parse.md)), and morphing 63 corpus pairs
  produces no invalid path and no endpoint drift above 1e-12.

### Not in v0.1

React, Vue, Svelte, React Native, gesture, drag, scroll, layout animation,
presence, timeline editor, UI components, themes, CSS framework, CLI, icon library.

## v0.1.x — v0.1 follow-ups, delivered 2026-10-31

The six questions left open at the v0.1 gate are implemented, tested and
documented. Each has an ADR and at least one browser or corpus verification.
(These were first filed as "v0.2"; they are engine refinements on the v0.1
architecture, so they are numbered v0.1.x and v0.2 keeps its planned scope,
Primitives, below.)

| # | Item | Result |
|---|---|---|
| 1 | `MotionPlan.sampleInto` | Optional member + `sampleInto(plan, t, out)` helper; `TransformPlan` reuses a caller-owned record (ADR-011). Measured honestly: it is **not faster**, the win is caller-owned lifetime. |
| 2 | Adaptive sampling | `adaptiveSampleCount` (curvature via sagitta), `sampling: "fixed" \| "adaptive"`; pairs keep equal counts. Corpus median 85 points/contour, 0 failures (ADR-013). |
| 3 | Public `getVelocity()` | Units/second, 0 after `set()` or for strings; tween now measures every frame so the getter is never stale (ADR-011). |
| 4 | Morph input convenience | `readPathData(element)` in `@fluxionkine/dom`, so `morph` stays DOM-free (ADR-004, ADR-011). |
| 5 | Curve output | `output: "bezier"` via deterministic Catmull-Rom, closed-seam continuous. Measured: **2.7× longer `d`** than polyline at equal samples — the win is smoothness at low counts (ADR-013, correcting ADR-009). |
| 6 | Colour names / `hsl()` / `oklch()` | All 148 CSS names, hsl/hsla with four hue units, oklch/oklab with out-of-gamut clamp. Colour moved to `@fluxionkine/core/color` (ADR-012). |

Verified at the end of this round: 462 tests passing (6 opt-in skips), typecheck and
dependency rules clean, every size within its limit, the four morph modes
invariant-clean over 63 corpus pairs each, and the two demo panels that changed
(B colour, D morph) checked in a browser at 390 / 768 / 1440 with zero overflow
and zero console messages.

Post-review fixes (2026-10-31, [ADR-006 amendment](docs/adr/006-scheduler.md)):
the first frame after an idle scheduler no longer jumps up to 40 ms; a binding
paints a driver's first move in the same frame; drivers reject a hand-rolled
`MotionValue` with a clear error; `MotionValue.set()` no longer allocates per
notification.

## Icon set — npm package (publish-ready)

A morph-friendly icon set of our own, built from construct parameters rather than
drawn path data ([ADR-014](docs/adr/014-icon-set.md)). It ships as
**`@fluxionkine/icons@0.1.0`** (MIT, publish-ready) from `packages/icons`; the
published `dist` bundles geometry and morph, so the package is self-contained.
It has a 26 KB gzip budget in `.size-limit.json`.

| Step | Scope | Status |
|---|---|---|
| Pilot | 24 icons (four families), 6 morph pairs, construct library, canonical writer, 16-rule validator, review workbench | ✅ 8 commits, `da7ff6f..ec8961b`; 0 errors |
| Explicit correspondence | The manifest's contour table drives the engine instead of a matcher ([ADR-015](docs/adr/015-explicit-contour-correspondence.md)): three-state links, both sides complete, `menu → close` collapses the middle bar, `eye → eye-off` keeps its pupil | ✅ |
| Quality gate | `inkRatio`, `selfIntersections`, `windingFlips`, `maxPointTravel` measured for the declared pairs, thresholds set from the measurements | ✅ `docs/evidence/icons/quality.md` |
| Warning hygiene | 53 structural findings waived with a written reason (ADR-014 §9); 0 unwaived warnings | ✅ |
| Owner style review | Five answers recorded in `de7a3d6`; the one technical correction (the >90° rotation claim) is in the Wave 1 plan | ✅ answered |
| **Wave 1** | +38 icons → **62 outline**; 6 solid variants (4 files + play/pause `solidSameAsOutline`); `settings` reworked to a stroke gear (192.50 → 105.44); `corner.radius-range` + `ink.outlier`; 9 new morph pairs → **15 pairs / 420 frames, 0 violations** | ✅ `8b1aff1`, `e98f3c2`; STOP-2 packet `docs/evidence/icons/wave1-review.md` |
| **npm package** | `@fluxionkine/icons@0.1.0` MIT, tsdown dist, self-contained bundle, raw `svg/` + `manifest.json`, 26 KB gzip budget, `npm pack` verified (73 files / 84 kB) | ✅ publish-ready; upload needs the `@fluxionkine` npm scope |
| Rotation interpolation | ADR-016 on the engine line: switch the three rotation probes to `rotation: "auto"`, add `angularMonotonicity`, re-measure | ✅ engine `efa3d45`; A 线 merge in the Wave 1 packet: `plus → close` ink max 1.1081 → 1.0015, angle error 0.0000°; chevrons below the 20° threshold (no-op) |
| Next review | Owner reads the STOP-2 packet (§8 has the seven questions); then `refresh ↔ check` (out of Wave 1) and the Wave 2 list | ⏳ waiting on the owner |

Wave 1 is the icon line's deliverable and stops at STOP-2. ADR-016 is merged and
the three probes are switched. The two 180° chevrons still "flip" rather than
"rotate" because their arms are congruent and parallel, so the shortest-motion
rule keeps θ below 20°; making them turn needs ADR-016's declarative-angle
future work, not a different correspondence table.

## Later

```text
v0.2 Primitives   Motion / Transition / Presence / Collapse / Morph / Layout
v0.3 React        hooks, bindings, primitives
v0.4 Components   AnimatedIcon, Switch, Checkbox, Radio, Accordion, Tabs, Progress
                  + FluxionKine icon spec & redrawn, morph-friendly icon set
v0.5 Interaction  Gesture, Drag, Hover, Press, Scroll, Inertia
v0.6 Ecosystem    Vue, Svelte, Web Components, Canvas adapters
v1.0 Stable
```
