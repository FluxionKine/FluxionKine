# ADR-004: Package boundaries and dependency direction

- Status: Accepted
- Date: 2026-10-30

## Decision

Allowed workspace dependencies (everything else is forbidden):

```text
geometry  → (nothing)
core      → (nothing)
morph     → geometry, core
dom       → core
```

```text
geometry ← morph → core ← dom
```

- **dom does not depend on morph.** dom binds any `MotionValue` output
  (number / string) to style, attribute or transform. Wiring a morph plan to an
  SVG `d` attribute is composition done by the user (or a future primitive).
- core, geometry and morph compile **without the DOM lib** and must run in Node,
  Bun, Workers and browsers. Access to `requestAnimationFrame` in core goes
  through the scheduler, typed locally, never through `lib.dom`.
- No framework dependency in any v0.1 package. No runtime third-party
  dependencies in v0.1.

## Enforcement

- `npm run depcheck` (dependency-cruiser, `.dependency-cruiser.cjs`) runs in CI and
  fails on forbidden edges or cycles.
- Per-package `tsconfig.json` sets `lib` without `DOM` for core / geometry / morph.
- `npm run size` (size-limit) enforces the gzip budgets in `.size-limit.json`.

## Revision log

- 2026-10-30: 工具链由 pnpm 迁移到 npm workspaces，本节命令随之改为 `npm run …`。
  决策内容（边界与依赖方向）未变。
