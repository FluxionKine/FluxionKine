# ADR-002: Plans accept any finite progress

- Status: Accepted
- Date: 2026-10-30

## Context

Under-damped springs overshoot: progress legitimately reaches `1.08` or `-0.03`.
Clamping at the driver kills the feel of the spring; asserting `0 ≤ t ≤ 1` in
plans makes overshoot a crash.

## Decision

`MotionPlan.sample(t)` MUST accept every finite `t`. Each plan documents its
out-of-range policy:

| Plan | Policy outside [0, 1] |
|---|---|
| NumberPlan | linear extrapolation |
| TransformPlan | per-component extrapolation; scale clamped at ≥ 0 |
| ColorPlan | extrapolate, then clamp channels to valid range |
| MorphPlan | per-point extrapolation |

Behaviour for non-finite `t` (NaN, ±Infinity) is unspecified in v0.1; plans may
throw in development builds.

## Invariants (tested for every plan)

- `sample(0)` equals `from`, `sample(1)` equals `to` (within float tolerance).
- For any finite `t`, output contains no `NaN` / `Infinity`, and for MorphPlan
  the serialized path is valid.
