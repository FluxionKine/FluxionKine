import { describe, expect, it } from "vitest";

import { motionValue } from "../src/value/motion-value";
import { writeValue } from "../src/internal/write";

describe("motionValue", () => {
  it("reads back its initial value", () => {
    const value = motionValue(42);
    expect(value.get()).toBe(42);
  });

  it("notifies subscribers synchronously, in subscription order", () => {
    const value = motionValue(0);
    const events: string[] = [];
    value.subscribe((next) => {
      events.push(`a:${next}:${value.get()}`);
    });
    value.subscribe((next) => {
      events.push(`b:${next}:${value.get()}`);
    });

    value.set(1);
    expect(events).toEqual(["a:1:1", "b:1:1"]);
    expect(value.get()).toBe(1);
  });

  it("does not notify for an Object.is-equal value", () => {
    const value = motionValue(0);
    let calls = 0;
    value.subscribe(() => {
      calls += 1;
    });

    value.set(0);
    value.set(0);
    expect(calls).toBe(0);

    value.set(1);
    expect(calls).toBe(1);
  });

  it("treats NaN as equal to NaN and -0 as different from 0", () => {
    const nan = motionValue(Number.NaN);
    let nanCalls = 0;
    nan.subscribe(() => {
      nanCalls += 1;
    });
    nan.set(Number.NaN);
    expect(nanCalls).toBe(0);

    const zero = motionValue(0);
    const seen: number[] = [];
    zero.subscribe((next) => {
      seen.push(next);
    });
    zero.set(-0);
    expect(seen).toEqual([-0]);
  });

  it("snapshots the listener list before notifying", () => {
    const value = motionValue(0);
    const events: string[] = [];
    let offSecond: (() => void) | undefined;

    value.subscribe((next) => {
      events.push(`first:${next}`);
      // Unsubscribing the second listener before its turn must prevent it.
      offSecond?.();
    });
    offSecond = value.subscribe((next) => {
      events.push(`second:${next}`);
    });

    value.set(1);
    expect(events).toEqual(["first:1"]);

    value.set(2);
    expect(events).toEqual(["first:1", "first:2"]);
  });

  it("does not run subscribers added during a notification", () => {
    const value = motionValue(0);
    const events: string[] = [];

    value.subscribe((next) => {
      events.push(`a:${next}`);
      if (next === 1) {
        value.subscribe((late) => {
          events.push(`late:${late}`);
        });
      }
    });

    value.set(1);
    expect(events).toEqual(["a:1"]);

    value.set(2);
    expect(events).toEqual(["a:1", "a:2", "late:2"]);
  });

  it("allows a re-entrant set and notifies immediately (no recursion guard)", () => {
    const value = motionValue(0);
    const a: number[] = [];
    const b: number[] = [];

    value.subscribe((next) => {
      a.push(next);
      if (next === 1) {
        value.set(2);
      }
    });
    value.subscribe((next) => {
      b.push(next);
    });

    value.set(1);

    expect(value.get()).toBe(2);
    expect(a).toEqual([1, 2]);
    expect(b).toEqual([2, 1]);
  });

  it("returns an idempotent unsubscribe function", () => {
    const value = motionValue(0);
    let calls = 0;
    const unsubscribe = value.subscribe(() => {
      calls += 1;
    });

    value.set(1);
    expect(calls).toBe(1);

    unsubscribe();
    unsubscribe();
    value.set(2);
    expect(calls).toBe(1);
  });

  it("notifies on the internal driver write path", () => {
    const value = motionValue(0);
    const seen: number[] = [];
    value.subscribe((next) => {
      seen.push(next);
    });

    writeValue(value, 3);
    writeValue(value, 3);
    writeValue(value, 4);

    expect(value.get()).toBe(4);
    expect(seen).toEqual([3, 4]);
  });

  it("reports zero velocity for values that were never driven, including non-numbers", () => {
    expect(motionValue(5).getVelocity()).toBe(0);
    expect(motionValue("hello").getVelocity()).toBe(0);
  });

  it("reports the velocity supplied with a driver write", () => {
    const value = motionValue(0);

    writeValue(value, 10, 42.5);
    expect(value.get()).toBe(10);
    expect(value.getVelocity()).toBe(42.5);

    // A write without a velocity reports 0 (unknown), not the stale value.
    writeValue(value, 20);
    expect(value.getVelocity()).toBe(0);
  });

  it("zeroes the velocity on a user set()", () => {
    const value = motionValue(0);
    writeValue(value, 10, 42);
    expect(value.getVelocity()).toBe(42);

    value.set(11);
    expect(value.getVelocity()).toBe(0);
    expect(value.get()).toBe(11);
  });
});
