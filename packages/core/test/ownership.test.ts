import { describe, expect, it } from "vitest";

import {
  attachDriver,
  detachDriver,
  isDriven,
  type ActiveDriver,
} from "../src/internal/ownership";
import { writeValue } from "../src/internal/write";
import { motionValue } from "../src/value/motion-value";

interface FakeDriver extends ActiveDriver {
  readonly name: string;
  stops: number;
}

function fakeDriver(name: string, initialVelocity: number): FakeDriver {
  const driver: FakeDriver = {
    name,
    stops: 0,
    stop(): void {
      driver.stops += 1;
    },
    velocity(): number {
      return initialVelocity;
    },
  };
  return driver;
}

describe("driver ownership registry", () => {
  it("attaches the first driver without inheriting anything", () => {
    const value = motionValue(0);
    const first = fakeDriver("first", 0);

    expect(attachDriver(value, first)).toBeNull();
    expect(isDriven(value)).toBe(true);
  });

  it("stops the previous driver and hands its velocity to the successor", () => {
    const value = motionValue(0);
    const first = fakeDriver("first", 12.5);
    const second = fakeDriver("second", 0);

    attachDriver(value, first);
    const inherited = attachDriver(value, second);

    expect(inherited).toBe(12.5);
    expect(first.stops).toBe(1);
    expect(isDriven(value)).toBe(true);
    expect(attachDriver(value, second)).toBe(0);
    expect(second.stops).toBe(0);
  });

  it("stops the active driver when the user calls set()", () => {
    const value = motionValue(0);
    const driver = fakeDriver("driver", 4);

    attachDriver(value, driver);
    value.set(7);

    expect(driver.stops).toBe(1);
    expect(isDriven(value)).toBe(false);
    expect(value.get()).toBe(7);
  });

  it("stops the active driver even when set() receives an equal value", () => {
    const value = motionValue(0);
    const driver = fakeDriver("driver", 4);

    attachDriver(value, driver);
    value.set(0);

    expect(driver.stops).toBe(1);
    expect(isDriven(value)).toBe(false);
    expect(value.get()).toBe(0);
  });

  it("does not stop the driver on a driver write", () => {
    const value = motionValue(0);
    const driver = fakeDriver("driver", 4);
    const seen: number[] = [];
    value.subscribe((next) => {
      seen.push(next);
    });

    attachDriver(value, driver);
    writeValue(value, 5);
    writeValue(value, 6);

    expect(driver.stops).toBe(0);
    expect(isDriven(value)).toBe(true);
    expect(value.get()).toBe(6);
    expect(seen).toEqual([5, 6]);
  });

  it("detaches only the driver that still owns the value", () => {
    const value = motionValue(0);
    const first = fakeDriver("first", 0);
    const second = fakeDriver("second", 0);

    attachDriver(value, first);
    detachDriver(value, second);
    expect(isDriven(value)).toBe(true);

    attachDriver(value, second);
    detachDriver(value, first);
    expect(isDriven(value)).toBe(true);

    detachDriver(value, second);
    expect(isDriven(value)).toBe(false);
  });

  it("detaches without a driver argument", () => {
    const value = motionValue(0);
    const driver = fakeDriver("driver", 0);
    attachDriver(value, driver);
    detachDriver(value);
    expect(isDriven(value)).toBe(false);
    expect(driver.stops).toBe(0);
  });

  it("does not stop a driver that re-attaches itself", () => {
    const value = motionValue(0);
    const driver = fakeDriver("driver", 3);
    attachDriver(value, driver);

    expect(attachDriver(value, driver)).toBe(3);
    expect(driver.stops).toBe(0);
  });
});
