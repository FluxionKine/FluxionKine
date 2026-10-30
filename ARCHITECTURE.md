# FluxionKine Architecture

> Plan the change. Drive the motion. Render anywhere.

FluxionKine is a lightweight, composable, framework-agnostic motion engine.
It is designed bottom-up: **Engine → Primitive → Binding → Component**.
v0.1 only builds the engine and proves the architecture with four demos.

## Core abstractions

```text
 MotionDriver ──drives──▶ MotionValue<number> ──progress──▶ MotionPlan<T>.sample()
 (spring/tween)                   ▲                                  │
       │                          │ set() from gesture/scroll/user   ▼
       └──── ticks from ──── Scheduler (single RAF)               Binding (dom/svg/…)
```

| Abstraction | Responsibility | Knows nothing about |
|---|---|---|
| `MotionValue<T>` | holds a value, notifies subscribers | time, drivers, rendering |
| `Scheduler` | single frame loop, delta, update/render phases | what tasks do |
| `MotionDriver` | changes a number over time | plans, rendering |
| `MotionPlan<T>` | maps progress → T | time, drivers, rendering |
| Binding | writes values to a target | how values were produced |

### MotionValue (v0.1)

`get / set / subscribe`. Notification is **synchronous**; setting an equal value
(`Object.is`) does not notify. No computed, no effects, no dependency tracking —
FluxionKine is not a reactivity system. `bind(source, plan, sink)` is a one-way
transform subscription, not a derived value.

### Scheduler

- One `requestAnimationFrame` loop for the whole engine; idle when no tasks.
- Two phases per frame: `update` (drivers) then `render` (bindings, batched writes).
- Frame delta is clamped (default 40 ms) so background tabs don't explode springs.
- Implementations: `BrowserScheduler` (default global), `ManualScheduler` for
  tests (`advance(ms)`). Every driver accepts `{ scheduler }`.

### Drivers

- **Spring** uses the analytic damped-harmonic-oscillator solution (frame-rate
  independent, deterministic), with explicit rest thresholds for velocity and
  displacement.
- **Tween** uses duration + easing; named easings resolve to cubic-bézier.
- Ownership & interruption: [ADR-003](docs/adr/003-driver-ownership-and-interruption.md).

### Plans

`interface MotionPlan<T> { sample(t: number): T }`. Accept any finite `t`
([ADR-002](docs/adr/002-out-of-range-progress.md)). Expensive work happens at
plan creation; `sample` stays cheap. Number paths aim for zero allocation per
frame; object-producing plans may add `sampleInto(t, out)` later.

## Packages

| Package | Purpose | Depends on | Budget (gzip) |
|---|---|---|---:|
| `@fluxionkine/core` | value, scheduler, drivers, plans, interpolation | — | 5 KB |
| `@fluxionkine/geometry` | pure path math: parse, normalize, sample, match, align, measure | — | 8 KB |
| `@fluxionkine/morph` | MorphPlanner → MorphPlan | geometry, core | 10 KB* |
| `@fluxionkine/dom` | style / attribute / transform bindings | core | 4 KB |

`*` revisited once the parser exists; correctness beats the number.
Boundaries: [ADR-004](docs/adr/004-package-boundaries.md).

## Decisions

| ADR | Title |
|---|---|
| [001](docs/adr/001-motion-interpolation-separation.md) | Motion and interpolation are separate |
| [002](docs/adr/002-out-of-range-progress.md) | Plans accept any finite progress |
| [003](docs/adr/003-driver-ownership-and-interruption.md) | One driver per value, velocity handoff |
| [004](docs/adr/004-package-boundaries.md) | Package boundaries & dependency direction |
| [005](docs/adr/005-morph-scope-v0.1.md) | v0.1 morph = closed filled contours |
| [010](docs/adr/010-number-serialization.md) | Number serialization: one formatter, two precision tiers |

## Open questions (decide after prototype)

1. Is `MotionPlan<T>` a public first-class abstraction? Validate with Number /
   Color / Transform / Morph.
2. Public `MotionValue.getVelocity()`? Internal only in v0.1.
3. Sampling strategy: fixed vs adaptive vs curvature-aware.
