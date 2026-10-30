# ADR-001: Motion and interpolation are separate subsystems

- Status: Accepted
- Date: 2026-10-30

## Context

Animation libraries usually fuse "how a value moves over time" with "what the
in-between states look like". That makes every new driver (gesture, scroll,
timeline) re-implement every interpolation (color, transform, path morph).

## Decision

1. A **MotionDriver** (spring, tween, later decay / gesture / scroll) only produces
   changes to a `MotionValue<number>`. Drivers never animate colors, transforms or
   paths directly.
2. A **MotionPlan<T>** only maps `progress: number → T`. It owns no time, no
   scheduler, no renderer.
3. Neither subsystem owns rendering. Rendering is a **binding** that subscribes to a
   `MotionValue` and writes to a target (DOM, SVG, canvas…).
4. Animating a non-number is always expressed as:
   `driver → MotionValue<number> (progress) → plan.sample() → binding`.
   `spring(x, 300)` is the degenerate case of an implicit number plan.

## Consequences

- Any driver can drive any plan with zero cross-dependencies.
- APIs like `spring(colorValue, "#f00")` are out of scope by design; if sugar is
  ever added it must desugar to progress + plan.
- Plans must define behaviour for progress outside `[0, 1]` — see ADR-002.
