/**
 * Analytic damped-harmonic-oscillator solver (ADR-007, task card M1-04).
 *
 * No numerical integration: the position and velocity are closed forms in the
 * offset `d = x - target`, so the result depends only on
 * `(physics, x0, v0, target, t)` and never on the frame sequence.
 *
 *   m·d'' + c·d' + k·d = 0
 *   ω0 = sqrt(k / m)          ζ = c / (2·sqrt(k·m))
 *
 * The solver is a pure function: it knows no scheduler, no `MotionValue` and
 * holds no state.
 */

import { MotionParameterError } from "../internal/errors";

/** Physical parameters of the spring. */
export interface SpringPhysics {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

/** Physical parameters plus the explicit rest thresholds (ADR-007 §2). */
export interface SpringConfig extends SpringPhysics {
  readonly restSpeed: number;
  readonly restDelta: number;
}

/** State of the spring at a point in time. Position is absolute (not offset). */
export interface SpringState {
  readonly x: number;
  readonly v: number;
}

/** Owner-approved defaults (task card M1-04, ADR-007 §3). */
export const DEFAULT_SPRING_CONFIG: SpringConfig = Object.freeze({
  stiffness: 170,
  damping: 26,
  mass: 1,
  restSpeed: 0.01,
  restDelta: 0.01,
});

/**
 * Width of the band treated as exactly critical damping. Inside it the closed
 * forms of the under/over-damped cases lose precision (ω_d or sqrt(ζ²-1) → 0),
 * while the critical form stays exact.
 */
const CRITICAL_EPSILON: number = 1e-9;

/** Throw a typed error unless `k > 0`, `c >= 0`, `m > 0` (ADR-007 §1). */
export function validateSpringPhysics(physics: SpringPhysics): void {
  const { stiffness, damping, mass } = physics;
  if (!Number.isFinite(stiffness) || stiffness <= 0) {
    throw new MotionParameterError(
      `spring stiffness must be a finite number > 0; received ${String(stiffness)}`,
    );
  }
  if (!Number.isFinite(damping) || damping < 0) {
    throw new MotionParameterError(
      `spring damping must be a finite number >= 0; received ${String(damping)}`,
    );
  }
  if (!Number.isFinite(mass) || mass <= 0) {
    throw new MotionParameterError(
      `spring mass must be a finite number > 0; received ${String(mass)}`,
    );
  }
}

/** Throw a typed error unless the rest thresholds are finite and non-negative. */
export function validateSpringConfig(config: SpringConfig): void {
  validateSpringPhysics(config);
  const { restSpeed, restDelta } = config;
  if (!Number.isFinite(restSpeed) || restSpeed < 0) {
    throw new MotionParameterError(
      `spring restSpeed must be a finite number >= 0; received ${String(restSpeed)}`,
    );
  }
  if (!Number.isFinite(restDelta) || restDelta < 0) {
    throw new MotionParameterError(
      `spring restDelta must be a finite number >= 0; received ${String(restDelta)}`,
    );
  }
}

/**
 * Position and velocity at `t` seconds.
 *
 * `t = 0` returns the initial state exactly. Negative `t` is not part of the
 * contract (a spring has no history) and also returns the initial state.
 */
export function solveSpring(
  physics: SpringPhysics,
  from: number,
  initialVelocity: number,
  target: number,
  t: number,
): SpringState {
  validateSpringPhysics(physics);
  if (!Number.isFinite(t)) {
    throw new MotionParameterError(`spring solve time must be finite; received ${String(t)}`);
  }
  if (t <= 0) {
    return { x: from, v: initialVelocity };
  }

  const { stiffness, damping, mass } = physics;
  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const d0 = from - target;
  const v0 = initialVelocity;

  let offset: number;
  let speed: number;

  if (Math.abs(zeta - 1) <= CRITICAL_EPSILON) {
    // Critically damped: d(t) = (d0 + (v0 + ω0·d0)·t)·e^(-ω0·t)
    const decay = Math.exp(-omega0 * t);
    const slope = v0 + omega0 * d0;
    offset = (d0 + slope * t) * decay;
    speed = (v0 - omega0 * slope * t) * decay;
  } else if (zeta < 1) {
    // Under-damped: damped oscillation with ω_d = ω0·sqrt(1 - ζ²).
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const alpha = zeta * omega0;
    const decay = Math.exp(-alpha * t);
    const cos = Math.cos(omegaD * t);
    const sin = Math.sin(omegaD * t);
    const amplitude = d0;
    const coefficient = (v0 + alpha * d0) / omegaD;
    offset = decay * (amplitude * cos + coefficient * sin);
    speed =
      decay *
      ((-alpha * amplitude + omegaD * coefficient) * cos +
        (-alpha * coefficient - omegaD * amplitude) * sin);
  } else {
    // Over-damped: two real roots r1,2 = -ω0·(ζ ∓ sqrt(ζ² - 1)).
    const root = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - root);
    const r2 = -omega0 * (zeta + root);
    const c1 = (v0 - r2 * d0) / (r1 - r2);
    const c2 = d0 - c1;
    const e1 = Math.exp(r1 * t);
    const e2 = Math.exp(r2 * t);
    offset = c1 * e1 + c2 * e2;
    speed = c1 * r1 * e1 + c2 * r2 * e2;
  }

  return { x: target + offset, v: speed };
}

/** The explicit rest predicate: both thresholds must hold (ADR-007 §2). */
export function isSpringAtRest(
  position: number,
  velocity: number,
  target: number,
  config: Pick<SpringConfig, "restSpeed" | "restDelta">,
): boolean {
  return Math.abs(velocity) < config.restSpeed && Math.abs(position - target) < config.restDelta;
}
