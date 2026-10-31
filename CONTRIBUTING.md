# Contributing

## Ground rules

1. Respect package boundaries ([ADR-004](docs/adr/004-package-boundaries.md)).
   `npm run depcheck` must pass.
2. Architecture changes need an ADR in `docs/adr/` (copy the format of 001).
3. Core / geometry / morph code must not use DOM or framework APIs.
4. Prefer deterministic tests (`ManualScheduler.advance(ms)`) over real time.
5. Every plan tests the ADR-002 invariants.
6. Keep size budgets green (`npm run size`). Raising a budget needs a reason in the PR.
7. Never commit anything from `references/icon300/` or `.tmp/`
   (see [references/README.md](references/README.md)).

## Package manager

**npm workspaces only.** No pnpm, no yarn, no lockfile mix-ups.

```sh
node -v     # >= 20 (22 or 24 recommended)
npm -v
npm ci      # install exactly what package-lock.json pins
```

- `package-lock.json` is committed; `pnpm-lock.yaml` / `yarn.lock` must not exist.
- Workspaces are declared in the root `package.json` (`"workspaces": ["packages/*"]`).
  Adding `apps/*` or `benchmarks` means editing that array, not a separate file.
- Root scripts fan out with `npm run <script> --workspaces --if-present`.
- Cross-package dependencies use `"*"` and resolve to the local workspace.
- If `node` is not on `PATH`, every nested script fails — put the Node install
  directory on `PATH` before running anything (on Windows that is usually
  `C:\Program Files\nodejs`).

## Layout

```text
packages/core       value, scheduler, drivers, plans, interpolation
packages/geometry   pure path math
packages/morph      morph planner + plans
packages/dom        DOM bindings
apps/playground     demos (M4)
benchmarks/         planning-cost vs frame-cost benches
docs/adr/           architecture decision records
docs/reports/       milestone gate reports
docs/evidence/      browser screenshots referenced by the reports
docs/tasks/, docs/design/   internal working docs (git-ignored, local only)
references/         local-only reference material (git-ignored content)
.tmp/               local cache: scratch scripts, throwaway artifacts, backups
```

`.tmp/` is git-ignored on purpose: it is the working cache for the icon corpus
scans, one-off scripts and local backups. Nothing there is a deliverable.

## Commits

Conventional style: `feat(core): …`, `fix(geometry): …`, `docs(adr): …`.
