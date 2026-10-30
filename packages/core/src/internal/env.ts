/**
 * Development/production switch for the invariants ADR-002 classifies as
 * "unspecified in v0.1" (non-finite plan progress, M1-08).
 *
 * Decision (to be recorded in the ADR-006 appendix): a single module-level
 * flag, detected from `NODE_ENV`, rather than a second build artifact.
 *
 * - Node, bundlers and test runners that define `NODE_ENV=production` get the
 *   production behaviour (return `NaN`, no throw).
 * - Everything else — including browser bundles without a `process` shim — is
 *   a development build and throws. ADR-002 explicitly allows plans to throw
 *   in development, and the input is always a programming error.
 *
 * `globalThis` is read with a local type so core needs neither `@types/node`
 * nor `lib.dom` (ADR-004). No `window` / `document` access at module level.
 */

interface ProcessLike {
  readonly env?: { readonly NODE_ENV?: string };
}

const host = globalThis as unknown as { readonly process?: ProcessLike };

export const DEV: boolean = host.process?.env?.NODE_ENV !== "production";
