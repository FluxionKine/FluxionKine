# Roadmap

## v0.1 — Engine ✅ shipped 2026-10-30

Goal: prove the engine architecture. Pass = four demos on one shared core.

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

## Open for v0.2 (decided at the M4 gate, not yet designed)

1. **`sampleInto(t, out)`** for object-producing plans — the open question in
   ARCHITECTURE.md. Zero-allocation per frame is unproven for object outputs.
2. **Adaptive sampling** — fixed 64 points is the v0.1 answer; curvature-aware
   sampling may beat it for long, thin shapes.
3. **`MotionValue.getVelocity()`** as public API — deferred in v0.1 (ADR-003).
4. **Morph input convenience** — `MorphInput` accepts a path string or a `Shape`;
   accepting an `SVGPathElement` (and therefore a live DOM node) is deliberately
   out of scope for a package that must not touch the DOM (ADR-004).
5. **Curve output for morph** — ADR-009 leaves the door open for an
   `output: "polyline" | "bezier"` option; needs its own ADR.
6. **Colour names / `hsl()` / `oklch()`** — B-08 kept them out of v0.1.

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
