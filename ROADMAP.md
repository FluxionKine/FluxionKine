# Roadmap

## v0.1 — Engine (current)

Goal: prove the engine architecture. Pass = four demos on one shared core.

| Milestone | Scope | Exit criteria |
|---|---|---|
| **M1 Core** | MotionValue, Scheduler (Browser + Manual), Spring, Tween, NumberPlan, internal driver ownership; minimal `bindStyle` | Demo A runs; deterministic tests via ManualScheduler; API + dependency review |
| ∥ Geometry spike | ☰ → × prototype with fixed sampling, throwaway code | Decide whether ADR-005 holds |
| **M2 Geometry** | parse (Illustrator-grade robustness), primitives → path, normalize, sample, match, align, measure | Parses 100% of local reference corpus; fixtures pass |
| **M3 Morph** | MorphPlanner, MorphPlan, cache; ColorPlan, TransformPlan in core | `sample(0/1)` invariants; no NaN across corpus pairs; planning vs frame benchmarks |
| **M4 DOM + Playground** | attribute / transform bindings, playground app | Demos B, C, D |

### Demos

- **A Spring** — SpringDriver → MotionValue → DOM binding (click to toggle, interruptible)
- **B Color** — TweenDriver → progress → ColorPlan → DOM
- **C Transform** — translate + rotate + scale via TransformPlan
- **D Morph** — SpringDriver → progress → MorphPlan → SVG `d`

### Not in v0.1

React, Vue, Svelte, React Native, gesture, drag, scroll, layout animation,
presence, timeline editor, UI components, themes, CSS framework, CLI, icon library.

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
