# Roadmap

## v0.1 — Engine ✅ milestone complete 2026-10-30 (not published)

Goal: prove the engine architecture. Pass = four demos on one shared core.

"Complete" means the milestone gate passed. Nothing is on npm: LICENSE, the
npm scope and the remote repository are still undecided, and every package is
`0.0.0` / `private`.

| Milestone | Scope | Status |
|---|---|---|
| **M1 Core** | MotionValue, Scheduler (Browser + Manual), Spring, Tween, NumberPlan, driver ownership, `bindStyle` | ✅ [gate](docs/reports/m1-gate.md) |
| ∥ Morph spike | ☰ → × prototype with fixed sampling (S-01/S-02) | ⏭ folded into M2/M3: ADR-005 held, so the throwaway prototype was not needed |
| **M2 Geometry** | parse, normalize, primitives → path, sample, match, align, measure, corpus harness | ✅ [gate](docs/reports/m2-gate.md) |
| **M3 Morph** | MorphPlanner, MorphPlan, LRU cache; ColorPlan, TransformPlan; benchmarks | ✅ [gate](docs/reports/m3-gate.md) |
| **M4 DOM + Playground** | attribute / transform bindings, playground with four demos | ✅ [gate](docs/reports/v0.1-release-gate.md) |

### Demos (all live in `apps/playground`, hash `#a`..`#d`)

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
