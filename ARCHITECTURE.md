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
- **Tween** uses duration + easing; named easings resolve to cubic-bézier
  (`ease-out` is the default curve, matching the near-critical default spring).
- Both accept `onComplete`, which fires **once** when a driver settles naturally —
  not on `stop()`, not when another driver interrupts it. A restarted driver can
  complete again and fire again.
- Ownership & interruption: [ADR-003](docs/adr/003-driver-ownership-and-interruption.md).

### Plans

`interface MotionPlan<T> { sample(t: number): T }`. Accept any finite `t`
([ADR-002](docs/adr/002-out-of-range-progress.md)). Expensive work happens at
plan creation; `sample` stays cheap. Number paths aim for zero allocation per
frame; object-producing plans may add `sampleInto(t, out)` later.

### Public API (v0.1)

```ts
// @fluxionkine/core — time and values
motionValue<T>(initial: T): MotionValue<T>
spring(value: MotionValue<number>, target: number, options?: SpringOptions): MotionDriver
tween(value: MotionValue<number>, target: number, options?: TweenOptions): MotionDriver
getDefaultScheduler(): Scheduler
class ManualScheduler implements Scheduler    // tests: advance(ms)
class BrowserScheduler implements Scheduler   // RAF, lazy singleton
bind<T>(source: MotionValue<number>, plan: MotionPlan<T>, sink: (v: T) => void): () => void

createNumberPlan(from: number, to: number): MotionPlan<number>
createColorPlan(from: string, to: string): MotionPlan<string>          // rgba(…) output
createTransformPlan(from: Transform2D, to: Transform2D): MotionPlan<Transform2D>
toCssTransform(t: Transform2D): string

// @fluxionkine/morph — shape morphing
createMorphPlan(from: MorphInput, to: MorphInput, options?: MorphOptions): MorphPlan
clearMorphPlanCache(): void
```

`MorphPlan` is `MotionPlan<string>`: the output is SVG path data shaped like
`M x y L x y … Z` per contour (ADR-009). `MorphOptions` carries `samples`
(default 64) and `precision` (default 3, per ADR-010).

Velocity stays internal: drivers carry it for the handoff but the returned object
is typed `MotionDriver`. Type contracts (`MotionValue`, `Scheduler`, `MotionPlan`,
`MotionDriver`, the option bags) live in a leaf `types.ts` per package and are
re-exported from `index.ts`. Implementations import the leaf module, never
`index.ts`: a type back-edge from `index.ts` is an `index → module → index` cycle,
which dependency-cruiser rejects (ADR-004). The published surface is unchanged.

### Bindings (v0.1)

```ts
bindStyle(element, property, value: MotionValue<number | string>, { unit?, scheduler? }): Unbind
bindAttribute(element, name, value: MotionValue<number | string>, { scheduler? }): Unbind
bindTransform(element, value: MotionValue<string>, { scheduler? }): Unbind
```

All three share one implementation (`dom/src/internal/binding.ts`): write the
bind-time value synchronously, coalesce later changes into the scheduler's
`render` phase, skip a write whose serialized text is unchanged, and release both
the subscription and any pending write from an idempotent unbind. The flush task
holds its render slot until a quiet frame — a per-change one-shot task would only
write every other frame, because the scheduler defers in-frame registrations.

### Composition, not computed values

A plan's output reaches the DOM through a `MotionValue` the caller owns. There is
no derived value and no `bind` overload that writes the DOM directly:

```ts
const d = motionValue(menuPath);
const plan = createMorphPlan(menuPath, closePath);   // expensive work, once
bind(progress, plan, (path) => d.set(path));          // one-way transform
bindAttribute(pathElement, "d", d);                   // render-phase write
```

The same shape works for colour (`bindStyle(el, "backgroundColor", colorValue)`)
and transforms (`bindTransform(el, transformValue)` fed by `toCssTransform`),
which is why `dom` needs no knowledge of `morph` (ADR-004).

### Geometry model (M2)

`Shape` is a list of `Contour`s of absolute `M / L / C / Z` segments.
`Contour.degenerate` marks an empty sub-path (a lone moveto) so callers never have
to special-case it; `SampledContour` carries `points`, `signedArea`, `arcLength`
and `degenerate`. Winding: positive `signedArea` is clockwise in SVG's y-down
space, so an outer contour is positive and a hole negative.

## Packages

| Package | Purpose | Depends on | Budget (gzip) |
|---|---|---|---:|
| `@fluxionkine/core` | value, scheduler, drivers, plans, interpolation | — | 5 KB |
| `@fluxionkine/geometry` | pure path math: parse, normalize, sample, match, align, measure | — | 8 KB |
| `@fluxionkine/morph` | MorphPlanner → MorphPlan | geometry, core | 10 KB* |
| `@fluxionkine/dom` | style / attribute / transform bindings | core | 4 KB |

`*` revisited once the parser exists; correctness beats the number.
Boundaries: [ADR-004](docs/adr/004-package-boundaries.md).

Measured after M3 (minified + gzip, `npm run size`): core **3.62 kB**,
geometry **6.98 kB**. `.size-limit.json` carries the current *limit* — ratcheted
to the measured value plus headroom after each gate (3.8 KB / 7.5 KB today) —
while the table above stays the architectural ceiling. Raising a limit needs a
reason in the PR (CONTRIBUTING rule 6); the table is only renegotiated by an ADR.

Core's limit moved from 3.5 to 3.8 KB in M3: the 3.5 figure was ratcheted from
the M1 slice (scheduler, drivers, one plan), and M3 added two whole plan families
— `ColorPlan` with a CSS colour parser and `TransformPlan` with a CSS
serializer — for **+0.54 kB**. Trimming diagnostics recovered 77 B, which would
have degraded error messages for a rounding error of headroom. The 5 KB
architectural ceiling is untouched.

## Decisions

| ADR | Title |
|---|---|
| [001](docs/adr/001-motion-interpolation-separation.md) | Motion and interpolation are separate |
| [002](docs/adr/002-out-of-range-progress.md) | Plans accept any finite progress |
| [003](docs/adr/003-driver-ownership-and-interruption.md) | One driver per value, velocity handoff |
| [004](docs/adr/004-package-boundaries.md) | Package boundaries & dependency direction |
| [005](docs/adr/005-morph-scope-v0.1.md) | v0.1 morph = closed filled contours |
| [006](docs/adr/006-scheduler.md) | One frame loop: phases, deferral, delta clamp, idle |
| [007](docs/adr/007-spring.md) | Spring: analytic solution, explicit rest thresholds, defaults |
| [008](docs/adr/008-easing.md) | Easing: CSS cubic-bezier, Newton + bisection, numerical velocity |
| [010](docs/adr/010-number-serialization.md) | Number serialization: one formatter, two precision tiers |

## Open questions (decide after prototype)

1. Is `MotionPlan<T>` a public first-class abstraction? Validate with Number /
   Color / Transform / Morph.
2. Public `MotionValue.getVelocity()`? Internal only in v0.1.
3. Sampling strategy: fixed vs adaptive vs curvature-aware.
