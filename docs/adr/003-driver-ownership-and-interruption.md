# ADR-003: One active driver per value; handoff keeps velocity

- Status: Accepted
- Date: 2026-10-30

## Context

Demo A (click to toggle) already interrupts a running spring. Without a rule,
two drivers fight over one value, or the new spring starts from rest and the
motion visibly "kinks".

## Decision

1. A `MotionValue` has at most **one active driver**. core keeps an internal
   `WeakMap<MotionValue, ActiveDriver>`.
2. Starting a driver on a value **stops the previous one** and, if the new driver
   can use it, **inherits the previous driver's current velocity**.
3. Calling `value.set()` from user code stops the active driver (user wins).
   Drivers write through an internal path that does not trigger this.
4. Velocity is **not** public API in v0.1 (`value.getVelocity()` is deferred).
   The handoff is internal to core.

## Consequences

- Retargeting is smooth by default.
- Promoting velocity to public API later is additive, not breaking.
- Multiple drivers composing on one value (additive animation) is explicitly not
  supported in v0.1.
