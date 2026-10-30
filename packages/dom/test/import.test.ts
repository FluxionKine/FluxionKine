/**
 * Import safety (task cards M1-10, M4-03): `@fluxionkine/dom` must be importable
 * with no DOM present. This file runs in the Node environment on purpose — it is
 * the only dom test without the happy-dom docblock.
 */

import { describe, expect, it } from "vitest";

import * as dom from "../src/index";

describe("@fluxionkine/dom import safety", () => {
  it("imports without touching document or window", () => {
    expect(typeof document).toBe("undefined");
    expect(typeof window).toBe("undefined");
    expect(typeof dom.bindStyle).toBe("function");
    expect(typeof dom.bindAttribute).toBe("function");
    expect(typeof dom.bindTransform).toBe("function");
  });

  it("can bind without a global DOM as long as the caller passes the target", () => {
    // The bindings never reach for `document` themselves; a caller-supplied
    // object is enough, which is what makes them usable in a worker or in SSR
    // where the element comes from somewhere else.
    const written: string[] = [];
    const fake = {
      style: new Proxy({} as Record<string, string>, {
        set(target, property, value: unknown): boolean {
          target[String(property)] = String(value);
          written.push(String(value));
          return true;
        },
      }),
    } as unknown as HTMLElement;

    const value = {
      current: "0",
      get: (): string => value.current,
      set: (next: string): void => {
        value.current = next;
      },
      subscribe: (): (() => void) => (): void => {},
    };

    const unbind = dom.bindStyle(fake, "opacity", value as never, { scheduler: { schedule: () => {}, cancel: () => {} } });
    expect(written).toEqual(["0"]);
    unbind();
  });
});
