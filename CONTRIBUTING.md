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
  Adding a package means editing that array, not a separate file.
- `apps/playground` is **local-only**: it is git-ignored, not a workspace, and
  must not add entries to `package-lock.json`. It consumes the local packages
  through the root `node_modules`; build `@fluxionkine/icons` first.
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
packages/icons      icon set (publish-ready @fluxionkine/icons)
apps/playground     local-only demos (git-ignored, not a workspace)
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

## Publishing

`@fluxionkine/icons` is the publishable package (`0.1.0`, MIT). The published
`dist` bundles geometry and morph, so it is self-contained. From the root:

```sh
npm run build -w @fluxionkine/icons
npm pack -w @fluxionkine/icons --dry-run   # inspect the 73-file tarball
npm publish -w @fluxionkine/icons           # needs the @fluxionkine npm scope
```

Bump the version and update `README.md` / `PROVENANCE.md` before publishing.
The engine packages remain private and use `0.0.0`.

## Commits

Conventional style: `feat(core): …`, `fix(geometry): …`, `docs(adr): …`.
