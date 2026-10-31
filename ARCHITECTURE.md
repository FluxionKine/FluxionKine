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
- Drivers only accept values created by `motionValue()`. `MotionValue` is a
  structural type, but a hand-rolled implementation (say, a framework adapter)
  has no driver write path, so `spring()` / `tween()` reject it at the call site
  with a `MotionParameterError`. Adapters drive a core `motionValue()` and
  subscribe their own state to it.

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
createTransformPlan(from: Transform2D, to: Transform2D): MotionPlan<Transform2D>
toCssTransform(t: Transform2D): string
sampleInto<T>(plan: MotionPlan<T>, t: number, out: T): T

// @fluxionkine/core/color — separate entry since v0.2 (ADR-012)
createColorPlan(from: string, to: string): MotionPlan<string>          // rgba(…) output

// @fluxionkine/morph — shape morphing
createMorphPlan(from: MorphInput, to: MorphInput, options?: MorphOptions): MorphPlan
clearMorphPlanCache(): void

// @fluxionkine/icons — npm package, 0.1.0 (ADR-014 §5)
ICONS, MORPH_PAIRS                    // the registry and its declared pairs
catalog(): readonly { path: string; content: string }[]
svgById(id): string | undefined
validateIcon(definition): IconReport
validateSvgText(svg): Finding[]
```

`MorphPlan` is `MotionPlan<string>`: the output is SVG path data, a polyline
(`M x y L x y … Z`, ADR-009) or Catmull-Rom cubics (`output: "bezier"`, ADR-013).
`MorphOptions` carries `samples` (default 64), `precision` (default 3, ADR-010),
`sampling` (`"fixed"` | `"adaptive"`), `output` and — since
[ADR-015](docs/adr/015-explicit-contour-correspondence.md) — an optional
`correspondence: readonly ContourLink[]`: three-state links (`{ from, to }`,
`{ from, to: null }`, `{ from: null, to }`) that say exactly what pairs up,
disappears and appears. Passing a table skips automatic matching entirely, the
output order becomes the table's order, and a table that is incomplete on either
side throws a `RangeError` named `MorphCorrespondenceError`. Omitting it keeps
the automatic matcher and reproduces the pre-ADR-015 bytes.

Since [ADR-016](docs/adr/016-rotation-interpolation.md) it also carries
`rotation` (`"none"` | `"auto"`, default `"none"`). `"auto"` gives every matched
pair a rigid decomposition — the centroid moves linearly, the residual
interpolates linearly, and the frame turns by `θ·t` about that centroid — but
only when the fitted angle reaches the 20° threshold; pairs below it, and every
plan without the option, keep the straight-line path and the pre-ADR-016 bytes.
The pairing still comes first (`correspondence` decides who morphs into whom),
and a disappearing or appearing contour never rotates. `"none"` and `"auto"`
are distinct cache entries; omitting the option shares the `"none"` entry.

`@fluxionkine/icons` is the packaged leaf (ADR-014 §5): it turns construct
parameters into SVG, validates the result, and hands the morph pairs' tables to
the engine. Its `IconDefinition.waivers` (ADR-014 §9) record the warnings the
geometry cannot avoid, so the validator report is expected to be free of
unwaived warnings. The package bundles `geometry` and `morph` into its own
`dist` so an npm consumer installs one self-contained package; the source-level
dependency direction is unchanged.

**Plan ahead, not on the interaction.** `createMorphPlan` is the expensive half:
real corpus icons take 4 ms median, 23 ms p95 and up to 34 ms to plan
([benchmarks/results.md](benchmarks/results.md)). Called inside a click handler
that is one or two dropped frames. Create plans when the component mounts (or at
idle time) and keep them; string inputs also hit the 64-entry LRU. Per-frame cost
is a different budget: about 0.2 ms median for fixed sampling + polyline, but
about 2 ms for adaptive + bezier, roughly 10× more, and it adds up per morphing
element. Prefer the defaults when several icons animate at once.

Velocity is public on the value since v0.2 (`MotionValue.getVelocity()`,
ADR-011); the driver's own handoff hook stays internal and the returned object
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
holds its render slot until a quiet frame, because a per-change one-shot task
would only write every other frame. A render task registered while drivers run
the `update` phase joins that same frame's render (ADR-006 amendment), so the
DOM shows a driver's first move in the frame it was computed.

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

Morph input can come from a live document without `morph` ever touching the DOM:

```ts
import { readPathData } from "@fluxionkine/dom";
const plan = createMorphPlan(readPathData(menuPath), readPathData(closePath));
```

`readPathData` is a two-line getter, but it is the only place where "a `<path>`
in the page" and "geometry" meet, and putting it in `dom` keeps `morph`
DOM-free.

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
| `@fluxionkine/core/color` | colour parsing and interpolation (subpath, ADR-012) | — | 2.7 KB |
| `@fluxionkine/geometry` | pure path math: parse, normalize, sample, match, align, measure | — | 8 KB |
| `@fluxionkine/morph` | MorphPlanner → MorphPlan | geometry, core | 10 KB* |
| `@fluxionkine/dom` | style / attribute / transform bindings | core | 4 KB |
| `@fluxionkine/icons` | icon set: construct library, canonical writer, validator, manifest, 66 SVG marks (npm package 0.1.0, publish-ready) | geometry, morph (bundled at build) | 26 KB |

`*` revisited once the parser exists; correctness beats the number.
Boundaries: [ADR-004](docs/adr/004-package-boundaries.md).

Dependency direction (an arrow reads "depends on"; nothing depends on `icons`):

```text
@fluxionkine/icons ──► @fluxionkine/morph ──► @fluxionkine/geometry
          │                     │
          └─────────────────────┴──► @fluxionkine/core ◄── @fluxionkine/dom

@fluxionkine/core/color — no dependencies (its own entry, ADR-012)
```

The two rules that keep it that way are in `.dependency-cruiser.cjs`:
`icons-allowed-deps` (icons may use geometry and morph only, never core or dom)
and `engine-does-not-depend-on-icons` (the engine packages stay unaware that
the icon set exists). The icons build bundles geometry and morph, so the
packaged `dist` is self-contained without changing that direction.

Measured after v0.2 (minified + gzip, `npm run size`): base core **3.29 kB**
(**3.49 kB** after the 2026-10-31 review fixes, +0.2 kB for the drivable-value
check and its error text),
colour subpath **2.62 kB**, geometry **7.35 kB**, morph **4.00 kB**
(2.06 kB before the explicit correspondence table, ADR-015; 2.93 kB before
rotation, ADR-016), dom **541 B**, icons **23.85 kB** (bundled; the 73-file
tarball is 84.3 kB).
`.size-limit.json` carries the current *limit* — ratcheted to the measured value
plus headroom after each gate (3.8 / 2.7 / 7.8 / 10 / 4 / 26 KB today) — while
the table above stays the architectural ceiling. Raising a limit needs a reason
in the PR (CONTRIBUTING rule 6); the table is only renegotiated by an ADR.

Two limit changes are on record. Core went 3.5 → 3.8 KB in M3 (two whole plan
families after the 3.5 figure had been ratcheted from the M1 slice). In v0.2 the
colour subsystem moved to its own entry ([ADR-012](docs/adr/012-color-subpath.md)),
which took **0.42 kB out of the base** (3.71 → 3.29) and put colour on a 2.7 KB
budget of its own — 1.19 kB of which is the 148-name table. Geometry's limit went
7.5 → 7.8 KB for curvature-aware sampling (+0.37 kB), still under the 8 KB
ceiling.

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
| [009](docs/adr/009-morph-output.md) | Morph output is a polyline, not a fitted curve |
| [010](docs/adr/010-number-serialization.md) | Number serialization: one formatter, two precision tiers |
| [011](docs/adr/011-velocity-and-sample-into.md) | Public getVelocity(), allocation-free sampleInto() |
| [012](docs/adr/012-color-subpath.md) | Colour ships as `@fluxionkine/core/color` |
| [013](docs/adr/013-sampling-and-output.md) | Morph sampling and output are both optional |
| [014](docs/adr/014-icon-set.md) | Icon set: construct model, package location, validation rules |
| [015](docs/adr/015-explicit-contour-correspondence.md) | Explicit contour correspondence: the table is the plan |
| [016](docs/adr/016-rotation-interpolation.md) | Rotation interpolation: optional, thresholded, per-contour rigid fit |

## Resolved questions (v0.1 → v0.2)

1. Is `MotionPlan<T>` a public first-class abstraction? **Yes** — it is the
   contract four unrelated output types share (number, colour, transform, path).
2. Public `MotionValue.getVelocity()`? **Yes in v0.2** — [ADR-011](docs/adr/011-velocity-and-sample-into.md).
3. Sampling strategy? **Both**: fixed (default) and curvature-aware adaptive,
   per [ADR-013](docs/adr/013-sampling-and-output.md).

## Open questions (next)

1. Zero allocation per frame is only proven for object outputs via `sampleInto`;
   string outputs still allocate. Is a shared buffer + `writeInto` worth it?
2. Adaptive sampling picks a count per contour pair; a global shape budget might
   cap planning cost more predictably.
3. Should `sampleInto` become required for object plans (breaking) or stay opt-in?
