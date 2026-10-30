import { describe, expect, it } from "vitest";

import { MotionParameterError } from "../src/internal/errors";
import {
  DEFAULT_SPRING_CONFIG,
  isSpringAtRest,
  solveSpring,
  validateSpringPhysics,
  type SpringPhysics,
} from "../src/drivers/spring-solver";

/**
 * RK4 reference integrator. Test-only: the engine never integrates numerically
 * (ADR-007 §1). Step is 1/1000 s, the tolerance target is < 1e-6 for t <= 2 s.
 */
function rk4(
  physics: SpringPhysics,
  from: number,
  initialVelocity: number,
  target: number,
  t: number,
): { x: number; v: number } {
  const dt = 1 / 1000;
  const steps = Math.round(t / dt);
  const acceleration = (position: number, velocity: number): number =>
    (-physics.stiffness * (position - target) - physics.damping * velocity) / physics.mass;

  let x = from;
  let v = initialVelocity;
  for (let step = 0; step < steps; step += 1) {
    const k1x = v;
    const k1v = acceleration(x, v);
    const k2x = v + (dt / 2) * k1v;
    const k2v = acceleration(x + (dt / 2) * k1x, v + (dt / 2) * k1v);
    const k3x = v + (dt / 2) * k2v;
    const k3v = acceleration(x + (dt / 2) * k2x, v + (dt / 2) * k2v);
    const k4x = v + dt * k3v;
    const k4v = acceleration(x + dt * k3x, v + dt * k3v);
    x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  }
  return { x, v };
}

const UNDERDAMPED: SpringPhysics = { stiffness: 100, damping: 10, mass: 1 }; // ζ = 0.5
const CRITICAL: SpringPhysics = { stiffness: 100, damping: 20, mass: 1 }; // ζ = 1
const OVERDAMPED: SpringPhysics = { stiffness: 100, damping: 80, mass: 1 }; // ζ = 4

describe("solveSpring", () => {
  it("matches an RK4 reference within 1e-6 in all three damping regimes", () => {
    for (const physics of [UNDERDAMPED, CRITICAL, OVERDAMPED]) {
      for (const t of [0.25, 0.5, 1, 1.5, 2]) {
        const analytic = solveSpring(physics, 0, 0, 100, t);
        const reference = rk4(physics, 0, 0, 100, t);
        expect(Math.abs(analytic.x - reference.x)).toBeLessThan(1e-6);
        expect(Math.abs(analytic.v - reference.v)).toBeLessThan(1e-6);
      }
    }
  });

  it("returns the initial state exactly at t = 0", () => {
    for (const physics of [UNDERDAMPED, CRITICAL, OVERDAMPED]) {
      const state = solveSpring(physics, 12.5, -3, 40, 0);
      expect(state.x).toBe(12.5);
      expect(state.v).toBe(-3);
    }
  });

  it("converges to the target as t grows", () => {
    for (const physics of [UNDERDAMPED, CRITICAL, OVERDAMPED]) {
      // The over-damped case has a slow root (~ -1.27 / s), hence a long horizon.
      const state = solveSpring(physics, 0, 0, 100, 50);
      expect(Math.abs(state.x - 100)).toBeLessThan(1e-6);
      expect(Math.abs(state.v)).toBeLessThan(1e-6);
    }
  });

  it("overshoots the target when under-damped", () => {
    let peak = Number.NEGATIVE_INFINITY;
    for (let step = 0; step <= 500; step += 1) {
      const state = solveSpring(UNDERDAMPED, 0, 0, 100, step / 1000);
      peak = Math.max(peak, state.x);
    }
    expect(peak).toBeGreaterThan(100);
  });

  it("never crosses the target when over-damped", () => {
    let peak = Number.NEGATIVE_INFINITY;
    for (let step = 0; step <= 500; step += 1) {
      const state = solveSpring(OVERDAMPED, 0, 0, 100, step / 1000);
      peak = Math.max(peak, state.x);
    }
    expect(peak).toBeLessThanOrEqual(100);
  });

  it("is frame-rate independent: two half steps equal one whole step", () => {
    const whole = solveSpring(UNDERDAMPED, 0, 0, 100, 0.4);
    const firstHalf = solveSpring(UNDERDAMPED, 0, 0, 100, 0.2);
    const secondHalf = solveSpring(UNDERDAMPED, firstHalf.x, firstHalf.v, 100, 0.2);
    expect(secondHalf.x).toBeCloseTo(whole.x, 9);
    expect(secondHalf.v).toBeCloseTo(whole.v, 9);
  });

  it("treats a velocity-carrying hand-off as a new initial condition", () => {
    const moving = solveSpring(CRITICAL, 50, 20, 100, 0.1);
    const fromRest = solveSpring(CRITICAL, 50, 0, 100, 0.1);
    expect(moving.x).toBeGreaterThan(fromRest.x);
  });

  it("rejects invalid physical parameters with typed errors", () => {
    for (const physics of [
      { stiffness: 0, damping: 10, mass: 1 },
      { stiffness: -1, damping: 10, mass: 1 },
      { stiffness: Number.NaN, damping: 10, mass: 1 },
      { stiffness: 100, damping: -1, mass: 1 },
      { stiffness: 100, damping: Number.POSITIVE_INFINITY, mass: 1 },
      { stiffness: 100, damping: 10, mass: 0 },
      { stiffness: 100, damping: 10, mass: -2 },
    ]) {
      expect(() => solveSpring(physics, 0, 0, 0, 0.1)).toThrow(MotionParameterError);
      expect(() => validateSpringPhysics(physics)).toThrow(MotionParameterError);
    }
  });

  it("accepts zero damping (legal but never settles) and validates the time", () => {
    expect(() => solveSpring({ stiffness: 100, damping: 0, mass: 1 }, 0, 0, 100, 0.1)).not.toThrow();
    // No friction: the oscillator keeps a velocity of ~0 only at turning points.
    const quarter = solveSpring({ stiffness: 100, damping: 0, mass: 1 }, 0, 0, 100, 0.05);
    expect(Math.abs(quarter.x - 100)).toBeGreaterThan(1);
    expect(() => solveSpring(UNDERDAMPED, 0, 0, 100, Number.NaN)).toThrow(MotionParameterError);
  });
});

describe("isSpringAtRest", () => {
  it("requires both the velocity and the displacement threshold", () => {
    const config = DEFAULT_SPRING_CONFIG;
    expect(isSpringAtRest(100, 0, 100, config)).toBe(true);
    expect(isSpringAtRest(100.005, 0.005, 100, config)).toBe(true);
    // Fast, but far away: not at rest.
    expect(isSpringAtRest(100.5, 0.005, 100, config)).toBe(false);
    // Close, but still moving: not at rest.
    expect(isSpringAtRest(100, 1, 100, config)).toBe(false);
  });

  it("matches the default thresholds", () => {
    expect(DEFAULT_SPRING_CONFIG).toEqual({
      stiffness: 170,
      damping: 26,
      mass: 1,
      restSpeed: 0.01,
      restDelta: 0.01,
    });
  });
});
